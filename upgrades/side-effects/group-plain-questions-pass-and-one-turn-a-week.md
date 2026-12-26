# Side-Effects Review — Group: a plain question about a pull request passes, and the idea review takes one small turn a week

**Version / slug:** `group-plain-questions-pass-and-one-turn-a-week`

**Change class:** correction — corrects: observed: from 22 to 25 December the command guard refused 253 commands in which a GitHub call stood beside a shell substitution, among them plain reads of pull requests that only named the field mergedAt or used a variable for the number; on 25 December 2026 one end-to-end test file held a test place for 92.1 seconds, nearly all of it waiting, one case after another; on 25 December 2026 the first full run of the weekly idea review was set to repeat every hour, and one project at its limit ended the run for the others; a file that reads the repair log stayed in the program after its last user was removed on 25 December 2026 — surface: command guard, reads of pull requests and runs and tests/e2e/presence-proxy.test.ts and src/ecosystem/EcosystemIdeaService.ts and that file is gone; the log, its writer and its checks stay as they are

1. **Harm, one per member:** (1) From 22 to 25 December the command guard refused 253 commands in which a GitHub call stood beside a shell substitution. The log keeps no command text for this rule; the twelve whose sessions were asked were all reads or notes, and none was a merge. (2) One end-to-end test file held a place in every full test run for 92.1 seconds, measured on 25 December 2026. Its cases wait for real timers, and each began only when the one before it had finished waiting. (3) The weekly review of similar projects would have repeated every hour. Seen on 25 December 2026, in its first full run; in the same run one project reached its limit and the others were not reached. The run noted 80 ideas and reviewed five. (4) On 25 December 2026 the last part that used a reader of the repair log was removed. The reader stayed behind: 140 lines that are built, checked and read by people, with nobody calling them.
2. **Smallest change:** (1) When every GitHub call in a command is a plain read, seven names that only read the merge state no longer count as the word merge, and a plain variable may stand behind a read of a pull request or a run. (2) Every waiting case gets its own folder, its own stand-ins and its own proxy, and the cases wait side by side, five at a time, the normal limit of the test runner. (3) One turn a week for all projects together, the one that waited longest first. A turn notes at most ten ideas, keeps the best five and reviews those. The hourly carry-on of an unread old commit is removed. (4) The one file is deleted. Nothing is put in its place.
3. **Left out:** (1) Notes that only name the program beside a substitution, variables in calls of the general interface, and any change to how a merge itself is checked. (2) Every wait keeps its length, also those that prove that a message is not sent. No case was dropped and no check was changed. (3) The old ideas are not deleted, they are only no longer picked up. No new setting, no change to the page, the routes or the bands. (4) The repair log itself, the part that writes it and all their tests stay.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The command guard reads the names of the merge state as ordinary words when every GitHub call is a plain read | group-plain-questions-pass-and-one-turn-a-week.md | upgrades/side-effects/plain-questions-pass-and-one-turn-a-week.eli16.md |
| Every waiting case has its own folder, stand-ins and proxy, so the cases wait at the same time | group-plain-questions-pass-and-one-turn-a-week.md | upgrades/side-effects/plain-questions-pass-and-one-turn-a-week.eli16.md |
| One turn a week for all projects together, at most ten ideas noted and the best five reviewed | group-plain-questions-pass-and-one-turn-a-week.md | upgrades/side-effects/plain-questions-pass-and-one-turn-a-week.eli16.md |
| One file that nothing calls any more is deleted | group-plain-questions-pass-and-one-turn-a-week.md | upgrades/side-effects/plain-questions-pass-and-one-turn-a-week.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed for the guard, the deleted file and the test; the idea review keeps its present switch. A revert removes each.

## Side-effects questions

1. **Over-block:** The guard refuses less than before. A harmless note with the word merge beside a substitution is still refused. The checks of the standby test are the same. A project can wait several weeks for its turn in the idea review. The deleted reader blocked nothing.
2. **Under-block:** The word merge itself still refuses wherever it stands. A merge inside a script that a command only starts is not seen, as before. Every window that proves that no standby message is sent is as long as before. Every check on an idea stays as it was; a very large project is not read to its end. The deleted reader guarded nothing.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority; the command guard keeps its existing one and refuses less. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The check of a real merge and the rules for removals, hard resets and forced pushes are untouched; the text for new and for updated agents is the same. The timers and files of the standby test belong to each case, so the cases do not meet. A failed project of the idea review keeps its three tries; no other project starts meanwhile. The writer of the repair log reads the end of its own file by itself, so its chain goes on.
6. **External surfaces:** None from the guard; the text of its notice is unchanged; None from the standby test; the full tests wait less for this file; The Ideas page of an agent that has the review switched on gets at most five new reviewed ideas a week; None from the deleted reader.
7. **Multi-machine posture:** each machine writes the guard at its own update; the idea review runs only on the machine that holds the lead, and the place of each project is in the shared record.
8. **Rollback cost:** revert the commit, or one member's files. The guard is written anew by every update, as before; no stored data is converted.

## Framework generality

The command guard is the same for claude-code and codex-cli; it reads the text of a command and has no branch for one program. The idea review, the deleted file and the test make no difference between frameworks.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The command guard: all 2,412 cases of 21 files pass (2,323 unit, 54 integration, 35 end to end), none skipped; without the change exactly 12 of 592 cases fail, the six planned ones in each copy of the guard.
- The standby test: no wrong result is repaired, so there is no failing run without the change; the same 44 cases take 22.9 instead of 92.1 seconds, compared case by case none waits noticeably shorter, and twenty repeats, 880 cases, all passed.
- The idea review: joined with main all unit, integration and end to end cases of 153 test files pass (18,397, 218 and 41), three known voice cases skipped; without the change five of 47 cases fail, as planned.
- The unused reader: nothing calls it, so no test can fail without the change; joined with main all 17,101 cases of 128 test files pass (16,907 unit, 169 integration, 25 end to end), three known voice cases skipped.

## 6b. Operator-surface quality

No new button and no new page; the Ideas page gets fewer and reviewed ideas.

## 6c. Delight the user

The owner gets a short list of ideas that was really reviewed, and a session is not stopped by a plain question.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The present hourly look of the idea review starts at most one turn a week; a turn is bounded by files, ideas, tokens and 30 minutes, and a failed one is tried at most three times.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all four runs completed; every point is answered in the member's record: one run for the command guard, four points, answered in the record, one run for the standby test, one point, after which every case was compared with its earlier time, one run for the idea review, eight points, two of which changed it, one run for the unused reader, no finding.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A question about a merge is not a merge

- Harm and count: from 22 to 25 December the command guard refused 253 commands in which a GitHub call stood beside a shell substitution. The log keeps no command text for this rule, so how many were plain reads is not known. The twelve of 25 December whose sessions were asked were all reads or notes, and none was a merge. Each cost seconds to a minute.
- Smallest change: when every GitHub call in the command is a plain read, seven names that only read the merge state no longer count as the word "merge", and a plain variable may stand behind a read of a pull request or a run.
- Left out: notes and messages that only name the program beside a substitution, variables in calls of the general interface (`gh api`), and any change to how a merge itself is checked.

### Decision-point inventory

One existing check in one hook: may a command run that holds a GitHub call and a substitution. No new check and no new permission.

### 1. Over-block

Less is refused than before. Still refused although harmless: a note or message that names the program beside a substitution, a read of the general interface with a bare variable, a variable that the shell cuts or changes, and a read written to a file. These are not part of this change.

### 2. Under-block

- The seven names are taken out only after every GitHub call in the command has been recognised as a plain read, and only as whole words. The word "merge" itself is not among them and still refuses, wherever it stands.
- A bare variable can split into several words. Behind `pr list`, `pr view`, `pr checks`, `run list` and `run view` these can only be further arguments, and none of these reads has an option that writes. Behind `gh api` an extra option could turn a read into a write, so that part is unchanged.
- A merge inside a script that is only started by the command is not seen, as before.

### 3. Level-of-abstraction fit

The check already recognises plain reads. The change stands in that place and uses the same recognition.

### 4. Signal vs authority compliance

The hook keeps its existing authority to refuse. See docs/signal-vs-authority.md. No model takes part.

### 5. Interactions

The check of a real merge (green checks, named pull request, named repository) is untouched. The rules for removals, hard resets, forced pushes and databases are untouched. The same text stands in the source for new and for updated agents; the tests run both copies.

### 6. External surfaces

None. The notice text is unchanged.

### 7. Multi-machine posture

Each machine writes the hook at its own update. Until then it refuses as before.

### 8. Rollback cost

Revert the commit and update. Nothing is stored.

### Class-Closure Declaration

`unbounded-self-action`: n/a, no loop, timer or retry is added.

### Seen before

Three earlier corrections of the same check: plain reads were let through, then quoted arguments and reads of runs, then a written-out clock beside the program's name. All three kept the search for the letters "merge" in the whole text. This change removes that search for plain reads only.

### Constitution check

One run at 22:20 Pacific on 25 December on the side-effects record and the patch, by the session for constitutional alignment, 112 standards, four possible findings. The program was not changed after it.

- **"Signal vs. Authority":** true, the hook still refuses on the word "merge" beside a substitution, also when every GitHub call is a plain read. Removing that search was weighed again after the check. It also stops a merge whose program name stands in a variable, or one sent to GitHub by another program, beside a harmless read. The check for plain reads sees neither of them. So the search stays, and only names that cannot start a merge are taken out.
- **"Judgment Within Floors" (seven names):** six are fields of GitHub's answer about a pull request, and `merged` is also the word of the list filter. They are matched as whole words, so a name such as the one that starts a merge through the general interface stays refused. A harmless note with the word "merge" beside a substitution is still refused; that costs seconds.
- **"Remove What Demands Attention":** the count is taken again one week after the installation. If plain reads are still refused then, the reading of the command itself is changed instead of adding another name.
- **"Occam's Razor":** checking only the GitHub calls and their arguments would not see the two cases named in the first point.

### Second-pass review

**Reviewer:** the session for identity and security levels, which did not write the change. Code read on 25 December 2026; pass at 6635b5c1, by reading only.

1. Every original call has to pass the check for a plain read before a name is taken out. A bare variable is allowed only behind reads of pull requests and runs, not in calls of the general interface.
2. The reader first asked for the names in argument position only, and then agreed to the whole text: no way to merge is added by it. A case for the use that justifies it was asked for and is in: a saved answer that is printed behind the word "merged".
3. Both copies of the hook match.

### Framework generality

The guard hook is the same for claude-code and codex-cli; it reads the text of a command and has no branch for one program.

## Member: The standby message test waits for its cases side by side

- **Harm:** one end-to-end test file held a place in every full test run for 92.1 seconds (measured on the Mac mini on 25 December 2026). Its cases wait for real timers, and each case began only when the one before it had finished waiting.
- **Smallest change:** every waiting case gets its own folder, its own stand-ins and its own proxy, and the cases then wait side by side, five at a time, which is the normal limit of the test runner.
- **Left out on purpose:** every wait keeps its length, also those that prove that a message is NOT sent. No case was dropped and no check was changed. Two other files that wait real time on purpose stay as they are.

### Summary of the change

describe.concurrent on the outer group of the file; beforeEach and afterEach with four shared variables become one helper, ownCase, that each of the 28 waiting cases calls. Tests only.

### Decision-point inventory

None added.

### 1. Over-block

None. The checks are the same.

### 2. Under-block

None known. Every window that proves that nothing is sent is as long as before.

### 3. Level-of-abstraction fit

Simplest sound route: the waiting is in the test file, so it is solved there; the test runner and its limits are not changed.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. Only a test file changes.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The timers of the proxy belong to each proxy, and its files lie in the folder of its case, so the cases do not meet.

### 6. External surfaces

None for an owner. Whoever runs the full tests waits less for this file.

### 7. Multi-machine posture

Nothing changes on any machine of an owner. The test uses a folder of its own for each case and removes it at the end.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The file proves the same as before in less time. Before: 92.1 seconds for 44 cases on the Mac mini on 25 December 2026. After: 22.9 seconds for the same 44 cases on the same machine. Compared case by case, none of the 44 took more than 23 milliseconds less or 32 milliseconds more than before, so no wait became shorter; they only overlap. Twenty repeats of the changed file, 880 cases, all passed, each repeat between 22.90 and 23.03 seconds (receipt scr-jstandbytrial-66a90b58). The verdict line of that receipt says RED, and only because three listed unit files gave no result: tests/unit/NovelFailureReviewer.test.ts, tests/unit/PrimaryAggregatorLease.test.ts and tests/unit/monitoring/FrameworkParitySentinel.test.ts. They were taken from an older list and had been removed from the main version the same evening; no case failed. With a busy processor, four copies of the file ran, each beside 12 busy threads on 10 cores: 45 of 45 cases passed in every copy (the 44 cases and one that checks the load), in 22.9 to 23.0 seconds (receipt scr-jstandbyload-49f370af, all green).

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop and no new entry in any file.

### Evidence pointers

tests/e2e/presence-proxy.test.ts, with its sister file tests/e2e/presence-proxy-session-liveness.test.ts and the two counting tests tests/unit/test-fixed-wait-ratchet.test.ts and tests/unit/localVerify/skipRatchet.test.ts. Before: 92.1 seconds for 44 cases on the Mac mini on 25 December 2026. After: 22.9 seconds for the same 44 cases on the same machine. Compared case by case, none of the 44 took more than 23 milliseconds less or 32 milliseconds more than before, so no wait became shorter; they only overlap. Twenty repeats of the changed file, 880 cases, all passed, each repeat between 22.90 and 23.03 seconds (receipt scr-jstandbytrial-66a90b58). The verdict line of that receipt says RED, and only because three listed unit files gave no result: tests/unit/NovelFailureReviewer.test.ts, tests/unit/PrimaryAggregatorLease.test.ts and tests/unit/monitoring/FrameworkParitySentinel.test.ts. They were taken from an older list and had been removed from the main version the same evening; no case failed. With a busy processor, four copies of the file ran, each beside 12 busy threads on 10 cores: 45 of 45 cases passed in every copy (the 44 cases and one that checks the load), in 22.9 to 23.0 seconds (receipt scr-jstandbyload-49f370af, all green).

### Seen before

- **Searched:** earlier changes of this test file, and open changes that touch it.
- **Found:** the waits were made to stretch with a busy machine in December 2026. No open change touches the file. Another end-to-end test, the one for the renewal of the serving lease, already lets its two cases wait side by side.
- **Differs:** here the cases shared four variables that were set up anew before each case. Those had to become the property of each case first.

### Constitution check

One completed run, 112 standards, one possible point. It was right and the record was changed; the code stays.

- **Did no single wait become shorter?** The first text gave the sum of all cases, 92.1 seconds before and after. The check said rightly that a shorter wait in one case could be hidden by a longer one in another. The two receipts were therefore compared case by case: the largest difference is 23 milliseconds less and 32 milliseconds more. The record now gives this comparison. Besides that, the lines with a wait or a limit are the same text as before.

### Second-pass review

**Reviewer:** Increasing Throughput, a session that did not write the change. It gave the order and read the finished code line by line. No Security Stalls reads the package before it is accepted.

**Verdict:** PASS on the code, on 25 December 2026, by reading.

1. All 28 waiting cases have a folder, stand-ins and a proxy of their own. The 16 cases without them only check text and share nothing.
2. The first plan of the reviewer took twenty copies in one row as a proof under load. It is not: the Mac mini runs such files strictly one at a time, so the row proves twenty repeats. The load is therefore shown in a trial of its own, with more busy threads than the machine has cores.

Tier 1. Runtime file: none; only tests/e2e/presence-proxy.test.ts changes. Test file: tests/e2e/presence-proxy.test.ts, with its sister file tests/e2e/presence-proxy-session-liveness.test.ts and the two counting tests tests/unit/test-fixed-wait-ratchet.test.ts and tests/unit/localVerify/skipRatchet.test.ts.

- **Harm removed.** One end-to-end test file held a place in every full test run for 92.1 seconds (measured on the Mac mini on 25 December 2026). Its cases wait for real timers, and each case began only when the one before it had finished waiting.
- **Smallest change.** Every waiting case gets its own folder, its own stand-ins and its own proxy, and the cases then wait side by side, five at a time, which is the normal limit of the test runner.
- **Left out on purpose.** Every wait keeps its length, also those that prove that a message is NOT sent. No case was dropped and no check was changed. Two other files that wait real time on purpose stay as they are.
- **Over-block and under-block.** None. No production code changes.
- **Failure.** If a case goes red, its own proxy is still stopped and its own folder is still removed; the other cases are not touched by it.
- **Does the server wait?** No. The server is not part of this change.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Nothing changes on any machine of an owner. The test uses a folder of its own for each case and removes it at the end.
- **External surfaces.** None for an owner. Whoever runs the full tests waits less for this file.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** earlier changes of this test file, and open changes that touch it.
- **Found:** the waits were made to stretch with a busy machine in December 2026. No open change touches the file. Another end-to-end test, the one for the renewal of the serving lease, already lets its two cases wait side by side.
- **Differs:** here the cases shared four variables that were set up anew before each case. Those had to become the property of each case first.

### Constitution check

One completed run, 112 standards, one possible point. It was right and the record was changed; the code stays.

- **Did no single wait become shorter?** The first text gave the sum of all cases, 92.1 seconds before and after. The check said rightly that a shorter wait in one case could be hidden by a longer one in another. The two receipts were therefore compared case by case: the largest difference is 23 milliseconds less and 32 milliseconds more. The record now gives this comparison. Besides that, the lines with a wait or a limit are the same text as before.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. Only a test file changes.

## Member: The review of similar projects takes one small turn a week

### Three questions

1. **Harm removed, and how often:** the weekly review of similar projects would have repeated every hour. Seen on 25 December 2026, in its first full run: a large project is read in portions, and the next portion was due after an hour instead of a week. In the same run one project reached its limit and the others were not reached. The run noted 80 ideas and reviewed five; most of the ideas noted earlier had never been reviewed.
2. **Smallest change:** one turn a week for all projects together, the one that waited longest first. A turn notes at most ten ideas, keeps the best five and reviews those. The hourly carry-on of an unread old commit is removed.
3. **Left out on purpose:** the old ideas are not deleted, they are only no longer picked up. No new setting, no change to the page, the routes or the bands.

### What is known and what is inferred

- Known: a very large project is not read to its end. A turn takes the change notes, the readme and the design documents first and leaves the rest.
- Known: with several projects on the list, each one has its turn only every few weeks.
- Known: a limit that strikes during the review leaves the kept ideas that were not yet reviewed behind for good. The best are reviewed first.
- Known: if the server restarts in the middle of a turn, the turn starts again at the next hourly look.

### What changes

- `src/ecosystem/EcosystemIdeaService.ts`: `nextInTurn` chooses the one project whose turn it is; `readCandidates` stops at ten noted ideas and saves the best five; `reviewIdeas` takes only ideas of the last week. The place in an unread commit is no longer kept.
- `docs/specs/ecosystem-idea-pipeline.md`, its plain companion and the public page say the same.
- `tests/integration/ecosystem-idea-service.test.ts`: three cases changed to the new rule, four new ones.

### 1. Over-block

A project can wait several weeks for its turn, and the retry button on the Ideas page puts it at the front of the line without skipping the week.

### 2. Under-block

None: every check on an idea (evidence, two blind reads, goal review) stays as it was.

### 3. Level-of-abstraction fit

In the service that decides what is read. The hourly look stays; it only finds nothing to do until the week is over.

### 4. Signal vs authority compliance

No permission is touched. The review gives advice and changes nothing by itself.

### 4b. Judgment-point check

The choice of the best five of ten is a fixed order: ideas in tested code before ideas in code before ideas in prose only. Whether an idea is good is still judged by the models afterwards.

### 5. Interactions

A failed project keeps its three tries with 30 minutes and 2 hours between them; no other project starts meanwhile. The notice after three failed weeks stays. The limits of a run stay and now belong to one project; reaching one ends its turn and is no failure.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

The owner gets a short list that was really reviewed instead of a growing pile.

### Self-action
one hourly look that starts at most one turn a week. A turn is bounded by files, ideas, tokens and 30 minutes; a failed one is tried at most three times.

### Simplest robust route
simplestRobustRoute: Required outcome: the review costs a small, known amount each week and every project has its turn. The wider way, a separate planner for each project with its own budget, is out: one line of turns gives the same with less. Failure prevented: a review that runs all day on one large project. Guard: five test cases that fail without the change; two more hold what must stay as it was.

### 7. Multi-machine posture
machine-local BY DESIGN: Only the machine that holds the lead reviews, as before. The place of each project in the line is in the shared record, so another machine that takes the lead goes on in the same order.

### Team posture
Who may see: unchanged. Who may act: unchanged, the page keeps its PIN.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the service, its design document, the log of all its runs, the record of its ideas, open and landed changes to the same file
- **Found:** the weekly date for each project, and the rule that an unfinished reading goes on after an hour
- **Differs:** the design allows several weeks for a large project, the program took several hours. Nothing limited the projects together.

### Constitution check

run once on 25 December at 22:13, completed, 112 standards, eight points. Two were taken into the change, six are answered.
- **Purpose Rule 4** (the text promised that interrupted ideas resume): right, corrected. A review resumes within the same week; what is not reviewed by then is left.
- **Never Silently Cut the Data a Decision Depends On** (files after the sixtieth, or after ten ideas, are not read): the cut is wanted, but it was silent. Each turn now writes how many files it read and left, and how many ideas it noted and kept.
- **Accepted Intake Must Drain** (the old ideas stay behind): answered. They were noted, never accepted for work. The Chief of Staff decided that a pile nobody reads is not kept up; nothing is deleted.
- **Judgment Within Floors** (one project a week, ten and five): answered. These are the size the Chief of Staff ordered for advice that nobody waits for. In the first full run five reviews were what one turn could pay for.
- **Signal vs. Authority** (a fixed order chooses the five): answered. The order uses a fact read from the project's own files, tested code or not. The models judge every idea that is kept. A good idea that stands only in prose can lose its place to one with tests; that is accepted.
- **Verify the State, Not Its Symbol** (a turn cut off by a restart is not counted): right, named under "Known". It starts again at the next hourly look.
- **An Instar Agent Always Serves a Team**: answered. Nothing about who sees or decides is touched.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), verdict PASS on the code after two points were corrected, by reading. 2026-12-25.

## Member: A reader of the repair log that nothing used any more is gone

- **Harm:** On 25 December 2026 the last part that used this reader was removed. The reader stayed behind: 140 lines that are built, checked and read by people, with nobody calling them.
- **Smallest change:** Delete the one file. Nothing is put in its place.
- **Left out on purpose:** The repair log itself, the part that writes it, the reading of the last lines at the start of that part, and all their tests stay. Old papers and the old specification still name the file, as history.

### Summary of the change

Delete src/remediation/audit/AuditProjection.ts, unused since #5266. AuditWriter, its hydration from the tail of the log, the stored log and all tests are unchanged.

### Decision-point inventory

The writer of the log keeps the chain of its entries, because it reads the end of its file by itself.

### 1. Over-block

Not possible: the deleted code blocked nothing.

### 2. Under-block

Not possible: the deleted code guarded nothing. Its former reader of unknown failures was removed before.

### 3. Level-of-abstraction fit

Simplest sound route: It is a removal inside the repair part. The part that writes and proves the log is not touched.

### Framework generality

Old parts that nothing uses cost time whenever somebody reads, checks or changes the program. They also suggest an ability that is not there.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

No other part of the program reads this class. The public door of the package does not name it.

### 6. External surfaces

None. No page, route, message or setting used it.

### 7. Multi-machine posture

The same on every machine. No setting, no saved record and no message between machines is involved.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

One unused file less, with the log and its writer unchanged. Counted on 25 December 2026 on the main line: no use outside the file itself.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The two parts that used this reader are gone, and now the reader is too. Nothing is left that waits for it.

### Evidence pointers

none changed; the cases of tests/unit/AuditWriter.test.ts show that the writer works as before. Counted on 25 December 2026 on the main line: no use outside the file itself.

### Seen before

- **Searched:** every file under src, scripts, skills and tests for the name of the file and of its class, also as text for a later load; lists that count files; the public door of the package.
- **Found:** only the file itself. Its last user went with pull request #5266, whose paper already says that this reader has no user left.
- **Changed:** the file is deleted.

### Constitution check

One completed run, 112 standards, no finding.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order. It changed nothing in the code. The package reader reads the change independently.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof is the search and the run named in this record, not this reading.

1. The change deletes one file and touches no other line.
2. I searched the main line myself for the name of the file and of its class in src, scripts, skills and tests. Only the file itself came up; the other places are old papers and an old specification.
3. The part that writes the log has its own reading of the end of the file. It does not use the deleted class.
4. No red run exists, and the record says why. That is right for code that nobody calls.

Tier 1. Runtime file: src/remediation/audit/AuditProjection.ts, deleted. Test file: none changed; the cases of tests/unit/AuditWriter.test.ts show that the writer works as before.

- **Harm removed.** On 25 December 2026 the last part that used this reader was removed. The reader stayed behind: 140 lines that are built, checked and read by people, with nobody calling them.
- **Smallest change.** Delete the one file. Nothing is put in its place.
- **Left out on purpose.** The repair log itself, the part that writes it, the reading of the last lines at the start of that part, and all their tests stay. Old papers and the old specification still name the file, as history.
- **Over-block and under-block.** Nothing is refused that was allowed before; the deleted file took no decision.
- **Failure.** If a use had been overlooked, the program would not build. The type check of the whole program and the build of the joined run would show it before the change lands.
- **Does the server wait?** No. The deleted file was never loaded by a running server.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The same on every machine. No setting, no saved record and no message between machines is involved.
- **External surfaces.** None. No page, route, message or setting used it.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every file under src, scripts, skills and tests for the name of the file and of its class, also as text for a later load; lists that count files; the public door of the package.
- **Found:** only the file itself. Its last user went with pull request #5266, whose paper already says that this reader has no user left.
- **Changed:** the file is deleted.

### Constitution check

One completed run, 112 standards, no finding.

### Framework generality

Old parts that nothing uses cost time whenever somebody reads, checks or changes the program. They also suggest an ability that is not there.
