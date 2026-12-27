# Side-Effects Review — Group: a worker conversation may leave a full Codex, and a journal test counts in place of timing

**Version / slug:** `group-leave-a-full-codex-and-count-in-the-journal-test`

**Change class:** correction — corrects: observed: on 26 December 2026 the server refused three times to move two working conversations off Codex, because no operator is recorded where only the agent writes; on 27 December 2026 a test about the journal failed once on a busy machine, 638 ms against a limit of 500 — surface: the change of engine of a conversation in which only the agent writes and one test file about the journal of an agent

1. **Harm, one per member:** (1) On 26 December 2026 the server refused three times to change the engine of two working conversations. A conversation in which only the agent writes never gets an operator, because the server learns the operator from a first message. So its work stands still while Codex is at its limit, although the owner has allowed the move in writing. (2) A test run of a change was red although that change had no part in it. Seen once, on 27 December 2026.
2. **Smallest change:** (1) Where the server would refuse for want of an operator, it asks one new rule. The rule carries exactly one written instruction of the owner, for conversations named in the settings, from Codex to Claude only, and proves all of it again at each write. LIVE: off until its setting is written; that needs a separate yes of the security side. (2) The case counts the calls to the disk during 1,000 recordings in place of the time.
3. **Left out:** (1) Every other permission and refusal. A later choice of engine stays, and the rule never touches it. (2) Every other time limit in the tests; the six that were red in the last 14 days are repaired.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The written instruction of the owner carries one move, proven again at each write | group-leave-a-full-codex-and-count-in-the-journal-test.md | upgrades/side-effects/leave-a-full-codex-and-count-in-the-journal-test.eli16.md |
| A test counts the calls to the disk and does not look at the clock | group-leave-a-full-codex-and-count-in-the-journal-test.md | upgrades/side-effects/leave-a-full-codex-and-count-in-the-journal-test.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen on a running server or in a test run, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** The move off Codex is off until `topicProfiles.standingEngineRule` is written, and removing that setting ends it at the next write. For the test a revert does.

## Side-effects questions

1. **Over-block:** The rule refuses when a reading is old, when the log was trimmed, or when somebody chose the engine after the conversation was created.
2. **Under-block:** A message of a person that only another, unavailable machine saw is missed by the rule for the engine; the named list of workers stands against that. A recording that became slow without asking the disk is no longer noticed by the journal test, and a call past the own door of the journal is not counted.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** the first member adds one narrow permission, off until its setting is written: the written instruction of the owner carries a move from Codex to Claude for a named worker conversation. The test touches no permission. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A signed operator record on another machine is asked first, as before. When the owner and the rule write at the same time, the choice of the owner stays. The exception is described in docs/specs/TOPIC-PROFILE-SPEC.md and its overview docs/specs/TOPIC-PROFILE-SPEC.eli16.md. The journal test has its own folder and its own journal.
6. **External surfaces:** The answer to a change of engine has one new sentence when something newer was there first.
7. **Multi-machine posture:** the machine that receives a change of engine decides from its own message log, stores and sessions; a message that only another, unavailable machine saw can be missed.
8. **Rollback cost:** revert the commit, or one member's files. Conversations that were moved stay on Claude until each move is undone. Nothing stored has to be put back.

## Framework generality

The move goes from codex-cli to claude-code and in no other direction; gemini-cli is never touched by it. The test is the same for claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The move off Codex: without the repair, with the new tests, 44 of 55 cases of the two test files pass and exactly eleven fail; with it, joined with main, all 4991 cases of the 243 named files pass (4132 unit, 614 integration, 245 end to end). 10 more need a helper script that the test machine does not have; they are named in the text of the member.
- The journal test: with a question to the disk planted into each recording, the new case fails with 1000 instead of 0, and the old case passes with the same fault; without it, joined with main, all 250 cases of the 10 named files pass (198 unit, 50 integration, 2 end to end), none skipped.

## 6b. Operator-surface quality

No new button or page. A change of engine has one new answer when something newer was there first.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The rule for the engine answers a change that somebody asks for; nothing runs by itself.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run each, two for the journal test), every run completed; every point is answered in the member's record: four possible points for the move off Codex, all answered in the record, one point for the journal test, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A worker conversation may leave a full Codex without a new question

- **Harm:** on 26 December 2026 the server refused three times to change the engine of two working conversations; eight such refusals stand in the record of the last seven days, all with the reason no-bound-operator. A conversation in which only the agent writes never gets an operator, because the server learns the operator from a first message. So its work stands still while Codex is at its limit, although the owner has allowed the move in writing.
- **Smallest change:** where the server would refuse for want of an operator, it asks one new rule. The rule carries exactly one written instruction of the owner, for conversations named in the settings, in one direction only, and it proves all of it again at each write. Beside it, the note that names the standard behind server.ts moves to the first lines of that file, unchanged: a code rule reads only the first 4,000 characters, and 66 were left before the note.
- **Left out on purpose:** every other permission and refusal. Without the setting nothing changes. A later choice of engine stays, and the rule never touches it. Clearing and re-applying a profile never ask the rule. The signed question to other machines is unchanged. The limits, the choice of account and every approval are as before.

### Summary of the change

One new module decides, the write surface asks it at one place, and the message log gets one reading method. Tier 1, the lightest of the review levels, though it adds a permission: it is off by default, goes in one direction, is taken back with one call, and another session decided its form before the code was written.

### Decision-point inventory

One: does the written instruction carry this one write. It is asked only where the server would refuse for want of an operator, and it can only turn that no into a yes for the one direction.

### 1. Over-block

The rule refuses when a reading is old, when the log was trimmed, or when somebody chose the engine after creation. The answer is then the same refusal as today.

### 2. Under-block

A person's message that only another, unavailable machine saw is missed. A log row that cannot be parsed and does not contain the conversation's number goes unnoticed.

### 3. Level-of-abstraction fit

Simplest sound route: the write surface that already holds every other permission for this write, so that no caller can go around it.

### Framework generality

The rule moves a conversation from codex-cli to claude-code and in no other direction. Sessions of claude-code, gemini-cli and others are never touched by it.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A signed operator record on another machine is asked first, as before. A confirmed proposal never joins the rule. A write of the owner and one of the rule at the same time go one after the other, and the owner's stays.

### 6. External surfaces

The answer to a profile write over the local route, one new sentence when something newer was there first, and the audit record.

### 7. Multi-machine posture

The machine that receives the write decides from its own message log, stores and running sessions. A person's message that only another, unavailable machine saw can be missed. The named list of workers stands against that; a machine that does not answer is never read as a no.

### 8. Rollback cost

Remove the setting: the rule is gone at the next write, without a restart. Or revert the change. Moves already made stay until they are undone.

### Conclusion

The refusal keeps its meaning, and the one case the owner had already decided no longer stops work. On 26 December 2026 the same way of reading took 0.3 seconds for a made-up log of 38 megabytes, about the size of a real one, and held up other work for at most 14 milliseconds at a time.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing runs by itself: the rule answers a write that somebody asks for.

### Evidence pointers

tests/unit/standing-engine-rule.test.ts, tests/unit/telegram-standing-rule-log.test.ts, tests/unit/topicProfileWriteSurface.test.ts, tests/integration/standing-engine-rule-real-parts.test.ts. On 26 December 2026 the same way of reading took 0.3 seconds for a made-up log of 38 megabytes, about the size of a real one, and held up other work for at most 14 milliseconds at a time.

### Seen before

- **Searched:** every place that refuses a profile write, the existing exceptions beside it, how a logged message is proven to be the owner's, the lists of standing sessions and of team conversations, the choice of account, and open pull requests.
- **Found:** an exception for app and Slack conversations and one for an operator known on another machine. Neither fits a Telegram conversation in which only the agent writes.
- **Reused:** the check that a logged row is the owner's own message, the write lock with its last look before writing, the server's own assessment of accounts, the audit record and the undo. No new store, no new route, no new question to other machines.
- **Not used:** a record of who created a conversation; the refused ones have none.

### Constitution check

One completed run, 113 standards, four possible points, all answered.

- **Is a log without a person's message proof enough?** Not alone. The conversation must be named in the settings, have a real running worker, no operator, no team and no later choice of engine. What an unavailable machine saw can be missed; the record names that limit. The act itself is taken back with one call
- **Why are two engines named in the rule?** Because the written instruction names exactly this one direction. A rule that takes engines from its settings could be widened by a setting, without the owner's word
- **Why must a session be running?** It is one of the conditions that were settled before the code was written: a running worker proves that the conversation is one of ours at work. A stopped one keeps the refusal of today
- **Where are the owner's own words?** On purpose not in a public text. The rule knows the instruction by the fingerprint of its text and checks at each write that the logged message is the owner's own. The reviewer saw the source

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, decided the conditions before the code was written and read the code on 26 December 2026.

**Verdict:** PASS on the code

1. The conditions were settled first: exactly one complete instruction of the owner, known by the fingerprint of its text; only worker conversations the rule names; a real running session; no person's message there; no operator, no team and no later choice of the engine.
2. The first reading of the finished code found one gap. A person could write while the change waited for its lock, and it would still have gone through. The message counters of both conversations are now taken before the log is read and compared again under the lock, with a case for each conversation.
3. The second reading covered that difference and passed.
4. The stated limit stays: a person's message that only another, unavailable machine saw can be missed.
5. Nothing is switched on by this change. Without the setting the refusal is as before.

Tier 1. Runtime file: src/core/standingEngineRule.ts, src/core/topicProfileWriteSurface.ts, src/core/topicCreationProvenance.ts, src/core/types.ts, src/messaging/TelegramAdapter.ts, src/commands/server.ts. Test file: tests/unit/standing-engine-rule.test.ts, tests/unit/telegram-standing-rule-log.test.ts, tests/unit/topicProfileWriteSurface.test.ts, tests/integration/standing-engine-rule-real-parts.test.ts.

- **Harm removed.** On 26 December 2026 the server refused three times to change the engine of two working conversations; eight such refusals stand in the record of the last seven days, all with the reason no-bound-operator. A conversation in which only the agent writes never gets an operator, because the server learns the operator from a first message. So its work stands still while Codex is at its limit, although the owner has allowed the move in writing.
- **Smallest change.** Where the server would refuse for want of an operator, it asks one new rule. The rule carries exactly one written instruction of the owner, for conversations named in the settings, in one direction only, and it proves all of it again at each write. Beside it, the note that names the standard behind server.ts moves to the first lines of that file, unchanged: a code rule reads only the first 4,000 characters, and 66 were left before the note.
- **Left out on purpose.** Every other permission and refusal. Without the setting nothing changes. A later choice of engine stays, and the rule never touches it. Clearing and re-applying a profile never ask the rule. The signed question to other machines is unchanged. The limits, the choice of account and every approval are as before.
- **Over-block and under-block.** Over-block: a worker that was moved and put back, or whose engine was chosen later, is not moved by the rule again. Under-block: a person's message known only to an unavailable machine is missed.
- **Failure.** Whatever is missing or unreadable leaves the refusal of today, and the audit names the reason. A changed setting, a new operator or a newer choice ends the permission also after the check, under the write lock.
- **Does the server wait?** The log is read once, in the background, only when the rule is set, the conversation is named and everything else already agrees.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that receives the write decides from its own message log, stores and running sessions. A person's message that only another, unavailable machine saw can be missed. The named list of workers stands against that; a machine that does not answer is never read as a no.
- **External surfaces.** The answer to a profile write over the local route, one new sentence when something newer was there first, and the audit record.
- **Rollback.** Remove the setting: the rule is gone at the next write, without a restart. Or revert the change. Moves already made stay until they are undone.
- LIVE: practice until three days after installation at the latest, Project Momentum, because it spends the allowance of another account. The setting is written only after Identity and Security Levels has agreed.

### Seen before

- **Searched:** every place that refuses a profile write, the existing exceptions beside it, how a logged message is proven to be the owner's, the lists of standing sessions and of team conversations, the choice of account, and open pull requests.
- **Found:** an exception for app and Slack conversations and one for an operator known on another machine. Neither fits a Telegram conversation in which only the agent writes.
- **Reused:** the check that a logged row is the owner's own message, the write lock with its last look before writing, the server's own assessment of accounts, the audit record and the undo. No new store, no new route, no new question to other machines.
- **Not used:** a record of who created a conversation; the refused ones have none.

### Constitution check

One completed run, 113 standards, four possible points, all answered.

- **Is a log without a person's message proof enough?** Not alone. The conversation must be named in the settings, have a real running worker, no operator, no team and no later choice of engine. What an unavailable machine saw can be missed; the record names that limit. The act itself is taken back with one call
- **Why are two engines named in the rule?** Because the written instruction names exactly this one direction. A rule that takes engines from its settings could be widened by a setting, without the owner's word
- **Why must a session be running?** It is one of the conditions that were settled before the code was written: a running worker proves that the conversation is one of ours at work. A stopped one keeps the refusal of today
- **Where are the owner's own words?** On purpose not in a public text. The rule knows the instruction by the fingerprint of its text and checks at each write that the logged message is the owner's own. The reviewer saw the source

### Framework generality

The rule moves a conversation from codex-cli to claude-code and in no other direction. Sessions of claude-code, gemini-cli and others are never touched by it.

## Member: Recording without the disk is counted, not timed

### Three questions

1. **Harm removed, and how often:** a test run of a change was red although that change had no part in it. Seen once, on 27 December 2026 at 05:27: 638 ms against a limit of 500.
2. **Smallest change:** the case counts the calls to the disk during 1,000 recordings in place of the time.
3. **Left out on purpose:** every other time limit in our tests. Six more files were red by the clock in the last 14 days; each was repaired after its last red. Limits that were never red stay.

### What is known and what is inferred

- Known: the case records 1,000 times which machine holds a conversation. For this kind the program makes no call to the disk; measured on the real code, 4.5 ms on a quiet machine.
- Known: with a fault planted in the program, one question to the disk per recording, the new case reports 1000 instead of 0.
- Known: the counter sits in the journal's own door to the disk. A call past that door would not be counted. The program has two such calls, both to resolve a file path: one at the start, one for the entry of an autonomous run that names files. Neither is reached by the entries of this case.
- Known: the entry of an autonomous run that names files does ask the disk on purpose, to keep foreign paths out. This case never covered it and does not now.
- Inferred: that the 638 ms came from a busy machine. The same case was green there in two other runs of that night.

### What changes

- `tests/unit/CoherenceJournal.test.ts`: in the case about a disk that does not answer, each call of the journal to the disk is counted. During the recordings the count must be 0; at the following write it must be above 0, so a dead counter cannot pass.

### 1. Over-block

None.

### 2. Under-block

A recording that became slow without asking the disk would no longer be noticed here. That was never the promise of this case.

### 3. Level-of-abstraction fit

In the test file itself. The program is not changed.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

None: the case has its own folder and its own journal.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: the case fails when a recording waits for the disk, and only then. A higher limit is out: it keeps the machine as the judge and sees a short wait not at all. Failure prevented: a red run for a change that is not the cause. Guard: with a planted question to the disk the case is red with 1000 instead of 0.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** all test files that compare a measured time with a limit, against the failures of the last 14 days
- **Found:** six more were red by the clock, all repaired since, partly by a wider margin, partly by dropping the limit
- **Differs:** here the promise itself can be counted, so no limit is needed.

### Constitution check

one run on this text, completed (113 standards, 27 December 2026): one point, the same as in the run before it (Verify the State, Not Its Symbol): a call to the disk past the journal's own door would not be counted. Read in the program: there are two such calls, both named above, and the entries of this case reach neither. The clock that stood here before saw such a call only when it was slow, so nothing is lost.

### Second-pass review

**Reviewer:** No Security Stalls (non-author), 27 December 2026: CODE PASS. Followed in the program: such a recording makes its checks in memory and then joins the queue, so zero calls is the true promise and no clock decides any more. To know: the counter sits in the journal's own door to the disk; a call past that door would not be counted.
