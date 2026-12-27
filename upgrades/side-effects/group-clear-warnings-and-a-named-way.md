# Side-Effects Review — Group: repository warnings name no wrong age, one look comes before the checks and a refused command names the way

**Version / slug:** `group-clear-warnings-and-a-named-way`

**Change class:** correction — corrects: observed: on 26 and 27 December 2026 two working sessions stopped in the middle of writing program source, because the refusal of their command did not say what is allowed; on 27 December 2026 the page Repositories named an age of 27 years for the oldest work, and at 390 pixels a long folder path ran out of its card; on 26 December 2026 eleven check programs started before every shell command, about 0.23 seconds of processor time each time, and nearly always ended at their first line — surface: the text a session reads when its command is refused and the page Repositories and its two warnings and the checks before a tool call of Claude Code sessions

1. **Harm, one per member:** (1) When a session sends a command that could open or merge a pull request in a hidden way, the command is refused. The text named the allowed way for papers and pictures, but not for program source and tests. Two sessions read the refusal as a ban on writing at all and stopped. (2) The page Repositories warns when work exists on one machine only. The warning ended with the age of the oldest such commit, and the date of a commit is whatever a clock or a tool wrote into it. On 27 December 2026 it named 9857 days, which is 27 years. On a phone a long folder path ran past the edge of its card. (3) Before each shell command an agent starts a row of small check programs. Eleven of them nearly always end at their first line, because the command has nothing to do with them. Together these eleven take about 0.23 seconds of processor time for each command.
2. **Smallest change:** (1) One sentence more in the text of that refusal: to write program source or tests in your own work copy, use the file editing tools. (2) Two endings are taken out of two sentences, and one line of style lets a long path break. (3) One program reads the command once. It starts a check, unchanged and with the same input, only when the first condition of that check can be true. In doubt it starts the check.
3. **Left out:** (1) The rule itself, what it reads in a command, and every other refusal text. A command that only writes source and is refused by mistake is still refused. (2) When a warning appears, how long new work may wait before it is named, what counts as a copy elsewhere, and the date in the answer of the server. (3) The guard against dangerous commands, the guard on who sent a message, and the gates for outside services keep their own start. The checks are not rewritten. The hooks for Codex are not touched. There is no setting.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The same commands are refused as before | group-clear-warnings-and-a-named-way.md | upgrades/side-effects/clear-warnings-and-a-named-way.eli16.md |
| When a warning appears has not changed | group-clear-warnings-and-a-named-way.md | upgrades/side-effects/clear-warnings-and-a-named-way.eli16.md |
| In doubt a check is started | group-clear-warnings-and-a-named-way.md | upgrades/side-effects/clear-warnings-and-a-named-way.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each takes away one thing that was seen or measured to stop or slow the work, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A check may be started although it is not concerned. That is wanted: in doubt it runs.
2. **Under-block:** A command that only writes source and looks like a hidden pull request command is still refused. The session now reads what to do instead. A commit dated in the future still holds a warning back until that day, as before. A check whose first condition is changed later without the look would not start. A test compares the two.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The sentence stands in the guard program that an update writes into the agent home. The page and the notice read the same two sentences. The look stands before the checks it starts; each check still decides and words its own refusal.
6. **External surfaces:** the settings file of Claude Code on each agent, where the line of the one look takes the place of the separate lines.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No stored data is converted. The update changes the settings file of each agent, and a revert alone does not change that back: the next update adds the eleven separate lines again and the one line of the look stays beside them. The checks then run twice, which costs time and changes no answer, until that line is taken out.

## Framework generality

The page Repositories does not look at which program runs. The refusal belongs to the command guard, whose text is the same wherever it is installed. The one look changes the registrations of claude-code only; the hooks for codex-cli are not touched, and gemini-cli has none of these checks.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The refusal: without the repair, with the new tests, 1028 of 1030 cases of the test file pass and exactly two fail; with it, joined with main, all 3219 cases of the 34 named files pass (3140 unit, 54 integration, 25 end to end), none skipped.
- The warnings: without the repair, with the new tests, 16 of 18 cases of the test file pass and exactly two fail; with it, joined with main, all 860 cases of the 28 named files pass (788 unit, 60 integration, 12 end to end), none skipped.
- The one look: 41 test files, joined with main of that minute, 38 of them with 537 cases on a Linux machine and three on a Mac mini, none skipped. One case was red on both, because it expected too much of a broken check; the case was corrected, and the last run with that file and eight beside it passes all 114 cases. With the old source and the new tests 20 cases fail.

## 6b. Operator-surface quality

Two warnings on the page Repositories are one part shorter, and a refusal that a session reads has one sentence more. No button or page is new.

## 6c. Delight the user

A warning can be believed again, and a session that is refused goes on by itself.

The pictures show made-up data only.

The page Repositories. Phone:

Before: upgrades/side-effects/shots/repository-warnings-without-a-wrong-age/before-390.png
After: upgrades/side-effects/shots/repository-warnings-without-a-wrong-age/after-390.png

The page Repositories. Computer:

Before: upgrades/side-effects/shots/repository-warnings-without-a-wrong-age/before-1280.png
After: upgrades/side-effects/shots/repository-warnings-without-a-wrong-age/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 or 27 December 2026, every run completed; every point is answered in the member's record: no point for the refusal, one possible point for the warnings, answered in the record, two completed runs for the one look, the last with eight possible points, of which two led to corrections of its paper and the others are answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the pages), each one opened:** upgrades/side-effects/shots/repository-warnings-without-a-wrong-age/before-390.png, upgrades/side-effects/shots/repository-warnings-without-a-wrong-age/after-390.png, upgrades/side-effects/shots/repository-warnings-without-a-wrong-age/before-1280.png, upgrades/side-effects/shots/repository-warnings-without-a-wrong-age/after-1280.png. The page Repositories. Before: both warnings end with an age, and at 390 pixels the long path runs past the edge of its card. After: the age is gone and the path breaks inside the card. The bar at the foot covers a line of the second card in both, because the picture shows the whole page.

## Member: A refused command also says how to write program source

- **Harm:** When a session sends a command that could open or merge a pull request in a hidden way, the command is refused. The text named the allowed way for papers and pictures, but not for program source and tests. On 26 and 27 December 2026 two sessions had only wanted to write source in their own work copy. They read the refusal as a ban on writing at all, and stopped.
- **Smallest change:** One sentence more in the text of that refusal: to write program source or tests in your own work copy, use the file editing tools. What is refused stays exactly the same.
- **Left out on purpose:** The rule itself, what it reads in a command, and every other refusal text are not touched. A command that only writes source and is refused by mistake is still refused.

### Summary of the change

The refusal also names the allowed way to write source and tests.

### Decision-point inventory

None. No decision is added or moved.

### 1. Over-block

None added. A command that only writes source can still be refused when its text cannot be read; the session now reads what to do instead.

### 2. Under-block

None. What is refused does not change.

### 3. Level-of-abstraction fit

Simplest sound route: The sentence stands in the one text that both the installation and the update take.

### Framework generality

The script is the same for Claude Code and for Codex.

### 4. Signal and authority

No authority changes. The file editing tools were allowed before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The guard’s decision, its exit code and its log line stay as they are.

### 6. External surfaces

None on a screen. The text a session reads after a refused command gets one line.

### 7. Multi-machine posture

Nothing is asked of another machine. Each machine gets the text with its own update.

### 8. Rollback cost

Reverting takes the sentence away at the next update. Nothing stored changes.

### Conclusion

A refused session reads what it may do. No number is promised. After an installation the text of one refusal is read once.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/unit/dangerous-command-guard-fail-closed.test.ts. No number is promised. After an installation the text of one refusal is read once.

### Seen before

- **Searched:** the texts of this refusal, both ways the script reaches an agent (a new installation and an update), and the tests of this guard.
- **Found:** the refusal already points to the file tool for texts. Source and tests were not named. Both ways take the text from the same place, so one line is enough.
- **Existing agents:** the script is written again at every update. No other step is needed.

### Constitution check

One completed run on 27 December 2026, 113 standards, no point.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole difference on 27 December 2026.

**Verdict:** CODE PASS on 27 December 2026 on head 1618264e35cecbcd904c05b7939b1b76cbe29ea5; the same seven lines now stand on the release that holds the text they change.

1. No fault was named. What is refused, the exit code and the log line do not change.
2. The sentence is true and opens nothing: the refusal already names the file tool for texts.

Tier 1. Runtime file: src/core/prMergeGuard.ts. Test file: tests/unit/dangerous-command-guard-fail-closed.test.ts.

- **Harm removed.** When a session sends a command that could open or merge a pull request in a hidden way, the command is refused. The text named the allowed way for papers and pictures, but not for program source and tests. On 26 and 27 December 2026 two sessions had only wanted to write source in their own work copy. They read the refusal as a ban on writing at all, and stopped.
- **Smallest change.** One sentence more in the text of that refusal: to write program source or tests in your own work copy, use the file editing tools. What is refused stays exactly the same.
- **Left out on purpose.** The rule itself, what it reads in a command, and every other refusal text are not touched. A command that only writes source and is refused by mistake is still refused.
- **Over-block and under-block.** Nothing more and nothing less is blocked.
- **Failure.** If the guard cannot read a command, it refuses as before. The sentence is only part of the text.
- **Does the server wait?** No. One more line of text is printed.
- **Layer and authority.** No authority changes. The file editing tools were allowed before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Nothing is asked of another machine. Each machine gets the text with its own update.
- **External surfaces.** None on a screen. The text a session reads after a refused command gets one line.
- **Rollback.** Reverting takes the sentence away at the next update. Nothing stored changes.
- LIVE: on with the installation

### Seen before

- **Searched:** the texts of this refusal, both ways the script reaches an agent (a new installation and an update), and the tests of this guard.
- **Found:** the refusal already points to the file tool for texts. Source and tests were not named. Both ways take the text from the same place, so one line is enough.
- **Existing agents:** the script is written again at every update. No other step is needed.

### Constitution check

One completed run on 27 December 2026, 113 standards, no point.

### Framework generality

The script is the same for Claude Code and for Codex.

## Member: The warnings about repositories no longer name an age, and long paths stay inside the card

- **Harm:** the page Repositories warns when work exists on one machine only. The warning ended with the age of the oldest such commit. The date of a commit is whatever a clock or a tool wrote into it. On 27 December 2026 the page said "oldest work 9857 days old", which is 27 years. A reader who sees that doubts the whole warning, although its main point is right. On the same day, at 390 pixels, a long folder path ran past the edge of its card and could not be read to the end.
- **Smallest change:** two endings are taken out of two sentences, and one line of style lets a long path break. No limit for believable dates is added: it would be one more rule, and the warning does not need the age.
- **Left out on purpose:** when a warning appears, how long new work may wait before it is named, what counts as a copy elsewhere, and the date in the answer of the server are the same. The repositories card still shows its own readings.

### Summary of the change

OwnedRepoRegistry.ts leaves the age out of the two sentences; console.css lets the title and the lines of a card break inside a long word.

### Decision-point inventory

None. No text is interpreted and no model is asked.

### 1. Over-block

None. No warning is added and none is held back.

### 2. Under-block

A reader can no longer see in the sentence that work has waited for a long time. The date is still in the answer of the server. As before, a commit dated in the future is named only once that day has passed.

### 3. Level-of-abstraction fit

Simplest sound route: the function that writes the two sentences, and the style that all cards of the console share.

### Framework generality

The change is in the server and in the page. It is the same for claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The style also applies to other cards with the same classes. It only acts on a word that is wider than its box, so every other card looks as before.

### 6. External surfaces

The titles and sentences of two warnings, on the page Repositories and wherever the same warnings are shown. No field of the answer changes.

### 6b. Operator-surface quality

The warning names the machine and the folder in plain words, and what would be lost. No number of a record, no route and no setting is in it. Agent proposes, operator approves: the page proposes nothing and asks for no decision here.

### 6c. Delight the user

A person can believe the whole warning, and read it whole on a phone.

1. Clear visual hierarchy: the title says what exists only once and where; the folder follows in the usual quiet line.
2. One obvious next action: none is added or taken away; the card opens as before.
3. Calm spacing and type: the same card, one sentence shorter.
4. No internal ids or raw formatting: folder names as the person knows them, no count of days that cannot be true.
5. On a phone a long path breaks inside the card and the page does not grow wider than the screen.

The page Repositories with two warnings. Phone

- Before: upgrades/side-effects/shots/repository-warnings-without-a-wrong-age/before-390.png

![Before: The page Repositories with two warnings. Phone](shots/repository-warnings-without-a-wrong-age/before-390.png)

- After: upgrades/side-effects/shots/repository-warnings-without-a-wrong-age/after-390.png

![After: The page Repositories with two warnings. Phone](shots/repository-warnings-without-a-wrong-age/after-390.png)

The page Repositories with two warnings. Computer

- Before: upgrades/side-effects/shots/repository-warnings-without-a-wrong-age/before-1280.png

![Before: The page Repositories with two warnings. Computer](shots/repository-warnings-without-a-wrong-age/before-1280.png)

- After: upgrades/side-effects/shots/repository-warnings-without-a-wrong-age/after-1280.png

![After: The page Repositories with two warnings. Computer](shots/repository-warnings-without-a-wrong-age/after-1280.png)

### 7. Multi-machine posture

Every machine reports its own repositories and builds its own sentences. A machine that has not been updated yet still sends the old sentence; nothing else depends on the wording.

### 8. Rollback cost

Revert the commit. Nothing is saved in a new form.

### Conclusion

The warnings say only what is known, and a phone shows them whole. The page was opened with made-up repositories at 390 and 1280 pixels, before and after. Before, three texts at 390 pixels were wider than their box; after, none. The page itself is not wider than the screen in either. A test gives the same warning a commit of three days ago and one with a fixed date from 2001: both sentences are now equal and name no age, and the answer of the server still holds the date.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, no timer and no message is added.

### Evidence pointers

tests/unit/owned-repo-registry.test.ts. The page was opened with made-up repositories at 390 and 1280 pixels, before and after. Before, three texts at 390 pixels were wider than their box; after, none. The page itself is not wider than the screen in either. A test gives the same warning a commit of three days ago and one with a fixed date from 2001: both sentences are now equal and name no age, and the answer of the server still holds the date.

### Seen before

- **Searched:** every place that builds a sentence with an age in the watch over repositories, the page that draws them, and the open pull requests for the same files.
- **Found:** two sentences use the date of a commit; the third age in that file counts from our own last look and is right, so it stays.
- **Not a repeat:** the waiting time before a warning also looks at dates, but asks whether work is new, and an old date there only means "not new".

### Constitution check

One completed run, 113 standards, one possible point, answered; it led to no change in the code.

- **The waiting time before a warning still looks at the date of a commit. Is that not the same mistake?** It is the same weak date, but a wrong one errs to the safe side there. Work whose date reads as old is named at once instead of after the usual wait, so the reader hears of it earlier, never later. A date that lies in the future would hold the warning back until that day; this was so before, was not seen in practice, and is not touched here. It is a question of its own, because the answer would change when a warning appears. In the sentence the same date was shown as a fact, and there it was wrong by years; that is what this change takes out

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the change and its test on 27 December 2026. Dashboard Makeover, also not the author, looked at the page.

**Verdict:** PASS on the code

1. Only the age leaves the two sentences. Which work is named, when, and what counts as a copy elsewhere are the same.
2. The date stays in the answer of the server, and the test holds that.
3. The style is shown by pictures and not by a test. The reader agreed: without a browser a test cannot measure where a line breaks.
4. Not beside another change of the same place in the style file without a join check.
5. **Pictures reviewed (c2-repoage):** before-390.png, after-390.png, before-1280.png, after-1280.png; opened by the reviewer Dashboard Makeover on 27 December 2026. Only made-up data; nothing is cut off after the change.

Tier 1. Runtime file: src/monitoring/ownedRepos/OwnedRepoRegistry.ts, dashboard/console/console.css. Test file: tests/unit/owned-repo-registry.test.ts.

- **Harm removed.** The page Repositories warns when work exists on one machine only. The warning ended with the age of the oldest such commit. The date of a commit is whatever a clock or a tool wrote into it. On 27 December 2026 the page said "oldest work 9857 days old", which is 27 years. A reader who sees that doubts the whole warning, although its main point is right. On the same day, at 390 pixels, a long folder path ran past the edge of its card and could not be read to the end.
- **Smallest change.** Two endings are taken out of two sentences, and one line of style lets a long path break. No limit for believable dates is added: it would be one more rule, and the warning does not need the age.
- **Left out on purpose.** When a warning appears, how long new work may wait before it is named, what counts as a copy elsewhere, and the date in the answer of the server are the same. The repositories card still shows its own readings.
- **Over-block and under-block.** Over-block: none; nothing is held or refused. Under-block: none; the same warnings appear at the same time.
- **Failure.** Nothing new can fail: two sentences are shorter and one line of style is added.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine reports its own repositories and builds its own sentences. A machine that has not been updated yet still sends the old sentence; nothing else depends on the wording.
- **External surfaces.** The titles and sentences of two warnings, on the page Repositories and wherever the same warnings are shown. No field of the answer changes.
- **Rollback.** Revert the commit. Nothing is saved in a new form.
- LIVE: on with the installation.

### Seen before

- **Searched:** every place that builds a sentence with an age in the watch over repositories, the page that draws them, and the open pull requests for the same files.
- **Found:** two sentences use the date of a commit; the third age in that file counts from our own last look and is right, so it stays.
- **Not a repeat:** the waiting time before a warning also looks at dates, but asks whether work is new, and an old date there only means "not new".

### Constitution check

One completed run, 113 standards, one possible point, answered; it led to no change in the code.

- **The waiting time before a warning still looks at the date of a commit. Is that not the same mistake?** It is the same weak date, but a wrong one errs to the safe side there. Work whose date reads as old is named at once instead of after the usual wait, so the reader hears of it earlier, never later. A date that lies in the future would hold the warning back until that day; this was so before, was not seen in practice, and is not touched here. It is a question of its own, because the answer would change when a warning appears. In the sentence the same date was shown as a fact, and there it was wrong by years; that is what this change takes out

### Framework generality

The change is in the server and in the page. It is the same for claude-code, codex-cli, gemini-cli or another framework.

## Member: One look before the check programs of a tool call

### Three questions

1. **Harm removed, and how often:** before each shell command an agent starts a row of small check programs. Eleven of them nearly always end at their first line, because the command has nothing to do with them. Measured on 26 December 2026: about 0.23 seconds of processor time before every command for these eleven alone.
2. **Smallest change:** one program reads the command once. It starts a check, unchanged and with the same input, only when the first condition of that check can be true. In doubt it starts the check.
3. **Left out on purpose:** the guard against dangerous commands, the guard on who sent a message, and the gates for outside services keep their own start. The checks themselves are not rewritten. The hooks for Codex are not touched. No setting.

### What is known and what is inferred

- Known: two of the eleven pinned sums belong to checks as they are after the change that made the secret reader private. If that change is ever taken back, both sums go back with it.
- Known: if the new program itself crashes, the eleven checks are not run for that one call; the crash leaves an error line. Before, each check could crash by itself.
- Known: the mark that a session must stand down is read a moment earlier than before. A mark written in that moment takes effect at the next call.
- Known: standing down and the inside of a fold did not occur in the real calls that were compared. These two are proven by made-up commands and by the cases.
- Known: a running session keeps the old way until it starts again. After a return to an older version the checks run twice until the next update.
- Known: the test that holds the checks and the look together also turns red when only a comment above the first condition of a check changes. Its message says what to look at and what to renew.
- Known: a line whose command was changed by hand stays. A line where only the time limit was changed by hand goes with the shipped ones, and the common limit of the look applies.
- Known: the look answers when all checks it started have answered. If one of them hung until the common limit, a refusal another one had already given would be lost for that call. Before, each check had a limit of its own.
- Inferred: about 0.22 seconds saved per command on the real mix. The count of program starts is measured, the time is measured on twenty harmless commands.

### What changes

- `src/core/PreToolLook.ts` (new): the program and its list of eleven checks, each with a condition that is as wide as the check's own first condition or wider.
- `src/core/instarSettingsHooks.ts`: one registration in place of eleven, and a function that takes out the eleven old ones.
- `src/core/PostUpdateMigrator.ts` and `src/commands/init.ts`: write the program for existing and for new agents.
- Eight test files: the conditions, the answers, and the update of existing settings.

### 1. Over-block

None new. A refusal comes from the same check program with the same input as before.

### 2. Under-block

This is the danger here: a check that is not started when it would have acted. Three things guard against it. Each condition is as wide as the first condition of its check or wider, read side by side by two people who did not write it. A call that cannot be read, has an unknown shape or makes a condition fail starts every check. And 63,692 different real calls were given to the old way and the new way: no check that would have acted was left out, and no answer differed.

### 3. Level-of-abstraction fit

In the list of registrations and one small program behind it. A condition on the registration itself was looked at: it can hold only one simple pattern, and most of our commands contain variables, for which it starts the check anyway.

### 4. Signal vs authority compliance

The new program refuses nothing by its own judgment. It hands on the refusal of a check. Of several answers the strictest is kept.

### 4b. Judgment-point check

The conditions are plain facts about the command: which words it holds, which tool it is, whether a marker file exists. Where words are not enough to be sure, the check starts and decides as before.

### 5. Interactions

The checks run side by side, as before. If two of them add a note, both notes are handed on. If a check answers with plain text while another gives a structured answer, only the structured one is handed on; to our knowledge plain text was not shown to the agent at this point before either. A line whose command was changed by hand is kept.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Commands start sooner, and the machine has more room for the work people asked for.

### Self-action
none new. The program runs once before a tool call and ends; it repeats nothing and stores nothing.

### Simplest robust route
simplestRobustRoute: Required outcome: every check that would act still acts, and a check that cannot act is not started. Removing checks is out: each was added after a real fault. Moving the checks into one program is out: they end their own process, so they would have to be rewritten, and the gain is already there without that. Failure prevented: a machine that is busy with its own checks. Guard: one test holds everything each of the eleven checks contains up to the end of its first condition, so a check that changes there without a look at its condition turns red.

### 7. Multi-machine posture
machine-local BY DESIGN: The program and the registrations are written on every machine by the update, and each machine looks only at its own commands and its own marker files. Two machines cannot disagree about anything here, because nothing is stored or exchanged.

### Team posture
Who may see: the owner and team members see no difference; the checks speak only to the agent. Who may act: nobody presses or decides anything here, and no right of an owner, a team member or an agent changes.

### 8. Rollback cost
Revert the commit. The update has changed the registrations in the settings file of each agent, and a revert alone does not change them back: the next update adds the eleven separate ones again, and the line of the look stays beside them. The checks then run twice, which costs time and changes no answer, until that one line is taken out.

### Seen before

- **Searched:** the eleven checks, the registration lists for new and existing agents, open and landed changes to the same files
- **Found:** the checks were added one after the other since spring 2026, each with its own registration; both lists were joined into one module on an earlier occasion because they had drifted apart
- **Differs:** nobody had put one look in front of them. The checks are kept as they are, so an open change to one of them does not collide with this in meaning.

### Constitution check

One run on this text on 27 December 2026, 02:50 Pacific, completed (113 standards, the whole text), eight possible points. An earlier run of 26 December had raised most of them. Two led to corrections of this paper, which were made after the run. Assessed by the author:

- **Rollback (Rule 74).** RIGHT, and corrected: the paper said that nothing is stored, but the update changes the settings file. What a revert leaves behind now stands under Rollback.
- **A time limit changed by hand (Rule 26).** RIGHT, and corrected: only a line whose command was changed is kept. A changed limit alone goes with the shipped line. That stands above.
- **One slow check and a refusal already given (Rule 57).** True and now named above. It needs a check that hangs until the common limit, which is the largest of the limits it replaces.
- **One crash passes by all eleven checks (Rule 1, and Rule 95 for the check that refuses in doubt).** True and named above. The look is one short program without any outside package, and whatever it cannot read starts every check. A crash of a check itself never stopped a command before either.
- **The old entries go when the new file is there (Rule 26).** The same update writes that file anew a moment earlier and reports an error if it cannot. The case with a file of one comment tests only the settings; other cases run the real program.
- **Session names over 128 characters (Rule 57).** The limit is the fold check's own: it ends at once for a longer name. The look repeats it.
- **No ceiling on what a check prints (Rule 60).** The checks are our own programs and print a few lines.

### Second-pass review

**Reviewer:** No Security Stalls (26 December): CODE PASS; read whole, each of the 11 conditions laid beside the first condition of its check as installed, each as wide or wider. Identity (26 December): the four conditions that protect something PASS for the same input and state; one timing limit named, it stands above. After the constitution check the test was made stricter and read again by No Security Stalls: PASS. On 27 December the change was laid on the new main and one expectation in a test was corrected; No Security Stalls compared both and carried the PASS. VERDICT: PASS.
