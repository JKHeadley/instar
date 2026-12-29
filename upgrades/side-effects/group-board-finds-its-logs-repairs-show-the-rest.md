# Side-Effects Review — Group: the maturation board finds its logs, and a repair shows what does the work afterwards

**Version / slug:** `group-board-finds-its-logs-repairs-show-the-rest`

**Change class:** correction — corrects: observed: on 28 December 2026 the maturation board said that it had no data for features whose logs held new rows that day, and on 28 December 2026 the reader of the first watched repair of the fixer found that it took a key press away and did not ask what depended on it — surface: the review of new features on the maturation board, and the instructions of the fixer and of its reviewer

1. **Harm, one per member:** (1) The maturation board decides from log files whether a new feature has proved itself. For eleven entries of its list it looked into a folder where nobody writes these files, and said no data. Seen on 28 December 2026, while the same logs received rows that day. (2) The fixer stopped something the program did and did not look what depended on it. Its own reviewer had no rule for that, so only a second reader saw it.
2. **Smallest change:** (1) The list names the folder in which the six files are really written, and one case compares the names in the list with the places in the source. LIVE: on with the installation. (2) One sentence for the fixer and one half sentence for its reviewer: whoever stops, removes or skips something shows in the change what does that work afterwards, or that nothing needs it. LIVE: on with the installation, where the fixer is switched on.
3. **Left out:** (1) The bars, the time windows and the steps of the board stay as they are. (2) Whether more repairs may start is decided separately, and the daily limit does not change.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The review of new features looks for its numbers in the right folder | group-board-finds-its-logs-repairs-show-the-rest.md | upgrades/side-effects/board-finds-its-logs-repairs-show-the-rest.eli16.md |
| The fixer and its reviewer ask what depended on a thing that a repair takes away | group-board-finds-its-logs-repairs-show-the-rest.md | upgrades/side-effects/board-finds-its-logs-repairs-show-the-rest.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets the review of new features read its logs where they are written, and one asks a repair what does the work of a thing it takes away, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the logs of the board a revert does. For the rule for repairs a revert does.

## Side-effects questions

1. **Over-block:** None: nothing is held back. A repair that removes something nobody needs has to say so before it passes.
2. **Under-block:** A log whose place the source does not name in one line can still stand wrongly in the list, and the new case says nothing about it. The rule is a sentence for a model and not a check in code.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** None is added. None is added; the review can only refuse more. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The numbers only bring a feature to the review; the review decides, and the floors before a step can only refuse. The review of a written plan keeps its shorter sentence.
6. **External surfaces:** The review of new features can show numbers, also bad ones, where it said no data; The text of repairs that the agent makes to its own program.
7. **Multi-machine posture:** Each computer reads its own logs. The rule is the same on each computer.
8. **Rollback cost:** revert the commit, or one member's files. The eleven entries say no data again; nothing is stored in a new form. The fixer and its reviewer lose the sentence; nothing is stored.

## Framework generality

The list is the same for every engine. The fixer gets the same sentence, whatever engine runs it.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The logs of the board, joined with main, on 28 December 2026: exactly the two planned cases fail without the change. With it all 875 cases of 45 files pass, none skipped.
- The rule for repairs, joined with main, on 28 December 2026: exactly the two planned cases fail without the change. With it all 1263 cases of 32 files pass, none skipped.

## 6b. Operator-surface quality

No page changes its form. No page changes for this part.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing repeats; the review runs as often as before. Nothing repeats; no further repair starts by it.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The list existed; it named a folder in which nobody writes. The rules for the review existed; none asked what depended on a removed thing.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the logs of the board; one run for the rule for repairs), every run completed; every point is answered in the member's record: One completed run for the logs of the board on 28 December 2026 with two points, both are answered in its record, One completed run for the rule for repairs on 28 December 2026 with two points, both are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The maturation board reads six logs where they are written

- **Harm:** the maturation board decides from log files whether a new feature has proved itself. For eleven entries of its list it looked into a folder where nobody writes these files, and said "no data". This was seen on 28 December 2026, while the same logs received rows that day. A review then orders a repair of something that works, and a real harm in these logs is not noticed either.
- **Smallest change:** the list now names the folder in which the six files are really written. Nothing else in the entries changes, and one case compares the names in the list with the places in the source.
- **Left out on purpose:** the bars, the time windows and the steps of the board stay as they are. A log whose place is put together over several lines of code is not covered by the new case.

### Summary of the change

Data only: the names of six log files in eleven entries of src/data/feature-ladders.json, 35 places in all. The board joins such a name to the home folder of the agent. The writers use the state folder, which is .instar below it.

### Decision-point inventory

None is added. The board decides by the same bars as before, now from the rows that are there. A met bar moves nothing by itself: it brings the feature before the recurring review, whose model decides. On another development agent whose promise review still practises, that feature may therefore come before the review once its bar is met.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

A log whose place is put together over several lines of code is not compared.

### 3. Level-of-abstraction fit

Simplest sound route: the list itself. The code that reads it is right and stays as it is.

### Framework generality

The list and the board are the same for claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

The change gives no new right. The numbers only raise a feature to the recurring review. The model of that review decides, and the floors in front of a move can only refuse. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Some entries will show numbers for the first time, and one of them may show a harm. The board then says so and moves nothing.

### 6. External surfaces

The review of new features. Its entries can now show numbers, also bad ones, where they said "no data".

### 7. Multi-machine posture

Each machine reads its own logs, as before. Nothing new is sent between machines.

### 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

### Conclusion

The board looks for each of the six logs in the folder in which its program writes it, and a case holds that. The board opens the same number of files as before, only in the right place. Nothing runs more often.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, no repeat and no message is added.

### Evidence pointers

tests/unit/feature-ladders-coverage.test.ts, tests/unit/PostUpdateMigrator-skillLearningConfigGitignore.test.ts. The board opens the same number of files as before, only in the right place. Nothing runs more often.

### Seen before

- **Searched:** every program that writes one of the six files, the code of the board that opens them, and open pull requests on the list.
- **Found:** the writers put the files into the folder logs below the state folder of the agent, on every installation. The list named the folder logs of the project.
- **Reused:** the existing test of the list. No new test file.
- **Not a repeat:** two cases fail without the change.
- **Honest limit:** the case knows only places that the source writes in one line. About any other log it says nothing and does not guess.

### Constitution check

One completed run on 28 December 2026 at 15:49 Pacific, 113 standards, two possible points, both answered.

- **May a met bar move a feature without judgment (Maturation Path)?** No, and the first text of this record said it wrongly. The numbers only raise a feature to the recurring review. The model of that review looks at them and decides, and the floors in front of a move can only refuse. The text under the decision points and under signal and authority now says so. The change touches nothing of this.
- **Is it shown that the board really reads these logs (Bug-Fix Evidence Bar)?** By the two cases, only in part: they show that the list now names the folder in which each program writes. The reading itself is old code with its own tests, which open a log by the name in the list. To be looked at after the installation: which of the eleven entries show numbers.

### Second-pass review

**Reviewer:** Machine Stewardship read the meaning, Claude Builder Three the code, on 28 December 2026. Neither wrote any of the change, the cases or this record.

**Verdict:** PASS

1. Machine Stewardship compared the six files with the programs that write them: each one is written below the state folder, on every installation.
2. The same reader asked for one plain sentence in this record: on another development agent whose promise review still practises, the board may move it on once its bar is met. It stands under the decision points.
3. The first form of the case demanded a known writer for every log. It was made smaller: it names only contradictions, and an unknown writer is not guessed.
4. Claude Builder Three read the final form and found nothing else changed in the eleven entries.
5. Two planned cases fail without the change.

**Added by the author after this review:** the sentence of point 2 was made exact after the constitution check. A met bar only brings the feature before the recurring review; its model decides whether the feature moves.
Afterwards the change was placed on a newer release that had edited other entries of the same list and added a case to the same test file. Both sets of edits are kept; the lines of this change are the same as the ones that were read.

Tier 1. Runtime file: src/data/feature-ladders.json. Test file: tests/unit/feature-ladders-coverage.test.ts, tests/unit/PostUpdateMigrator-skillLearningConfigGitignore.test.ts.

- **Harm removed.** The maturation board decides from log files whether a new feature has proved itself. For eleven entries of its list it looked into a folder where nobody writes these files, and said "no data". This was seen on 28 December 2026, while the same logs received rows that day. A review then orders a repair of something that works, and a real harm in these logs is not noticed either.
- **Smallest change.** The list now names the folder in which the six files are really written. Nothing else in the entries changes, and one case compares the names in the list with the places in the source.
- **Left out on purpose.** The bars, the time windows and the steps of the board stay as they are. A log whose place is put together over several lines of code is not covered by the new case.
- **Over-block and under-block.** Over-block: none; nothing is held back. Under-block: a log whose place the source does not name in one line can still stand wrongly in the list, and the new case says nothing about it.
- **Failure.** A file that is missing in the right folder gives "no data", as before.
- **Does the server wait?** No.
- **Layer and authority.** The change gives no new right. The numbers only raise a feature to the recurring review. The model of that review decides, and the floors in front of a move can only refuse. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads its own logs, as before. Nothing new is sent between machines.
- **External surfaces.** The review of new features. Its entries can now show numbers, also bad ones, where they said "no data".
- **Rollback.** Revert the commit. Nothing is stored in a new form.
- LIVE: on with the installation.

### Seen before

- **Searched:** every program that writes one of the six files, the code of the board that opens them, and open pull requests on the list.
- **Found:** the writers put the files into the folder logs below the state folder of the agent, on every installation. The list named the folder logs of the project.
- **Reused:** the existing test of the list. No new test file.
- **Not a repeat:** two cases fail without the change.
- **Honest limit:** the case knows only places that the source writes in one line. About any other log it says nothing and does not guess.

### Constitution check

One completed run on 28 December 2026 at 15:49 Pacific, 113 standards, two possible points, both answered.

- **May a met bar move a feature without judgment (Maturation Path)?** No, and the first text of this record said it wrongly. The numbers only raise a feature to the recurring review. The model of that review looks at them and decides, and the floors in front of a move can only refuse. The text under the decision points and under signal and authority now says so. The change touches nothing of this.
- **Is it shown that the board really reads these logs (Bug-Fix Evidence Bar)?** By the two cases, only in part: they show that the list now names the folder in which each program writes. The reading itself is old code with its own tests, which open a log by the name in the list. To be looked at after the installation: which of the eleven entries show numbers.

### Framework generality

The list and the board are the same for claude-code, codex-cli, gemini-cli or another framework.

## Member: A repair shows what does the work afterwards

- **Harm:** the fixer stopped something the program did and did not look what depended on it. Its own reviewer had no rule for that, so only a second reader saw it.
- **Smallest change:** one sentence for the fixer and one half sentence for its reviewer: whoever stops, removes or skips something shows in the change what does that work afterwards, or that nothing needs it.
- **Left out on purpose:** nothing. Whether more repairs may start is decided separately; the daily limit does not change here.

### Summary of the change

reviewRuleLines adds a second half to rule 6 for fixes; for design drafts the rule stays. workerReviewGuidanceLines adds one line for fixes. Both prompts are built from these functions. The checksum in the test that holds the whole prompt of the reviewer was computed again from the code for fixes; the one for design drafts did not change.

### Decision-point inventory

The reviewer gets one more reason to refuse a repair. It is a model that reads the change; no fixed pattern decides.

### 1. Over-block

A repair that removes dead code without saying why may be refused once.

### 2. Under-block

The reviewer sees only the change itself. If the change claims that nothing depends on the thing and that is wrong, it may not notice.

### 3. Level-of-abstraction fit

Simplest sound route: the one list both texts are built from.

### Framework generality

The text is the same whichever model repairs or reviews. It names no program.

### 4. Signal and authority

The reviewer may refuse for one more reason. No limit, switch or right changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

All other rules stay. The limit for repairs a day, the switches and the rights stay as they are.

### 6. External surfaces

The instructions of the fixer and its reviewer.

### 7. Multi-machine posture

The text is part of the program and is the same on every machine. Nothing is stored or shared.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The fixer and its reviewer now ask what does the work afterwards. On the code before this change the new case fails, because neither text says a word about what does the work afterwards.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The question is answered in each repair, or the repair is refused.

### Evidence pointers

tests/unit/feedback-factory/execute-review-rules-shared.test.ts. On the code before this change the new case fails, because neither text says a word about what does the work afterwards.

### Seen before

- **Searched:** the rules the fixer and its reviewer read, and every test of them.
- **Found:** both read the same list from one file, so the sentence stands there once for both.
- **Differs:** design drafts keep the old rule, because a draft stops nothing yet.
- **Same line of work:** the rule about breakage asked for regressions a careful reader would catch, but did not name this kind.

### Constitution check

The check was completed on this record on 28 December 2026, against 113 standards. The run named two points.

- **The daily limit of repairs can hold back an urgent one.** Not part of this change. The limit stood before, it is a setting, and a person can still repair by hand at any time. This change only says that the limit stays as it is.
- **The look after one week named nobody.** Right. It is named now: echo-feedback-reports counts on 6 January 2027 and reports to echo-ladder-operations.

**Simplest route.** One sentence in the list both sides already read. A program that looks for removed lines would find the words and not what depended on them.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** PASS on the code

- The reader had found the missing question in the first watched repair, and confirmed that the new sentence would have caught it.
- Right as built: the proof has to stand in the change itself, and design drafts keep the old rule and their checksum.
- To watch: a repair that only removes dead code now needs a sentence or a test that nothing needs it. On 6 January 2027 echo-feedback-reports counts how many repairs were refused by the new half alone, and whether rightly, and reports to the reader.

Tier 1. Runtime file: src/feedback-factory/execute/reviewRules.ts. Test file: tests/unit/feedback-factory/execute-review-rules-shared.test.ts.

- **Harm removed.** The fixer stopped something the program did and did not look what depended on it. Its own reviewer had no rule for that, so only a second reader saw it.
- **Smallest change.** One sentence for the fixer and one half sentence for its reviewer: whoever stops, removes or skips something shows in the change what does that work afterwards, or that nothing needs it.
- **Left out on purpose.** Nothing. Whether more repairs may start is decided separately; the daily limit does not change here.
- **Over-block and under-block.** A right repair can be refused because it does not show what nobody needs any more. The fixer then gets one more try with that finding.
- **Failure.** If a model does not follow the sentence, the reviewer still has the rule, and every repair is read by somebody else as before.
- **Does the server wait?** No new wait.
- **Layer and authority.** The reviewer may refuse for one more reason. No limit, switch or right changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The text is part of the program and is the same on every machine. Nothing is stored or shared.
- **External surfaces.** The instructions of the fixer and its reviewer.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation; the daily limit of repairs stays as it is.

### Seen before

- **Searched:** the rules the fixer and its reviewer read, and every test of them.
- **Found:** both read the same list from one file, so the sentence stands there once for both.
- **Differs:** design drafts keep the old rule, because a draft stops nothing yet.
- **Same line of work:** the rule about breakage asked for regressions a careful reader would catch, but did not name this kind.

### Constitution check

The check was completed on this record on 28 December 2026, against 113 standards. The run named two points.

- **The daily limit of repairs can hold back an urgent one.** Not part of this change. The limit stood before, it is a setting, and a person can still repair by hand at any time. This change only says that the limit stays as it is.
- **The look after one week named nobody.** Right. It is named now: echo-feedback-reports counts on 6 January 2027 and reports to echo-ladder-operations.

**Simplest route.** One sentence in the list both sides already read. A program that looks for removed lines would find the words and not what depended on them.

### Framework generality

The text is the same whichever model repairs or reviews. It names no program.
