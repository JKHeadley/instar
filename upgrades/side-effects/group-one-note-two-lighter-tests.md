# Side-Effects Review — Group: one projects note a day, and three steadier or lighter test files

**Version / slug:** `group-one-note-two-lighter-tests`

**Change class:** correction — corrects: observed: on 2026-12-23 one projects list was submitted five times and delivered three times (Telegram messages 158682, 158687, 158693); two tests failed eight times between 12 and 23 December 2026 on a fixed time of their own — surface: the Chief of Staff daily note, and one time in each of two tests

1. **Harm, one per member:** on 23 December 2026 the owner got the same projects list three times in 77 minutes. In every full test run one test file starts about 240 git programs too many. Two tests failed eight times between 12 and 23 December on a fixed time of their own; two of the eight were in red full runs.
2. **Smallest change:** the loop writes its attempt down before it sends, and a question leaves after two delivered notes; real git builds the test repository once and each case gets a copy; one test gets 120 seconds, the other compares a pause with the time one removal takes in the same run.
3. **Left out:** each member's own list is in its section below. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One attempt a day, and a question leaves the note after two delivered notes | group-one-note-two-lighter-tests.md | upgrades/side-effects/one-note-two-lighter-tests.eli16.md |
| One test file builds its practice repository once and copies it for each case | group-one-note-two-lighter-tests.md | upgrades/side-effects/one-note-two-lighter-tests.eli16.md |
| One test gets the 120 seconds it needs; one compares a pause with the time a removal takes | group-one-note-two-lighter-tests.md | upgrades/side-effects/one-note-two-lighter-tests.eli16.md |

The three members share no file. Each was read alone by somebody other than its author. They are tested and landed together, so no version with only some of them exists.

## Decision points

- **Why together:** one full test run serves three changes. Each can be undone alone, because no file is shared.
- **Interactions between the members:** none. The first changes the Chief of Staff's note, the second only one test file about old working folders, the third only one time in each of two other test files.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** a note that truly failed waits for the next day.
2. **Under-block:** other senders can still submit a held message twice.
3. **Level of abstraction:** each change is in the code that caused the harm.
4. **Signal vs authority:** no message of anybody else is stopped, and no member decides over another part.
5. **Interactions:** see above and each member's section.
6. **External surfaces:** the daily note in Telegram: fewer copies and fewer repeated questions. The other two members have none.
7. **Multi-machine posture:** the note's record is replicated as before; the test files are the same on every machine.
8. **Rollback cost:** revert the commit, or one member's files. Nothing stored needs repair.

## Self-action

unbounded-self-action: n/a. An existing repeat is removed. No new loop, timer or retry.

## Seen before

- **Searched:** each member's cause in source, tests, message history and pull requests (2026-12-23).
- **Found:** the same list sent twice on 2 December 2026; an earlier change to which questions agents answer. For the reaper test file nothing. For the two fixed times see that member's section.
- **Differs:** see each member's section.

## Constitution check

One run on the combined text, 111 standards, 1 advisory finding, on the first member, no code change:

- **Judgment within floors (why a question leaves after exactly two notes):** two is the owner's own rule of 2026-12-06, not a tuned value. The question is not lost: it stays on the project's page and returns to the note when the owner acts or the project's state changes.
- **From the run on the version with two members, still true:** the note is sent even when the record before it is refused by the store. It was so before; the worst case is one more copy after a restart on the same day. Holding the note back would silence it whenever the store refuses.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: The projects note goes out once a day

1. **Harm:** the owner got the same list three times in 77 minutes. On 2 December the same thing happened twice in 31 minutes (153027, 153064).
2. **Smallest change:** the loop writes the note record before the send and updates it after; a question that stood in two delivered notes is left out; a note that arrived late counts, once per Telegram message id (on 3 of the last 16 days, 17, 19 and 23 December, the first try was held and came late).
3. **Left out:** the delivery service and its answer to the caller; a second try on the same day; any change to single urgent messages.

### Summary

Tier 1: three source files (two lines in `src/commands/server.ts` hand the loop the conversation's history), one test file, one sentence in the spec. A revert undoes it. Old records stay readable.

### Decision points

- **Cadence:** the attempt counts, not the success. The loop cannot see whether a failed send was held.
- **Counting a question:** only notes known to be delivered. A held note counts when this machine's history shows an outgoing automated message in the same topic, with exactly the same text, at or after the attempt. A message id is stored on the record it proves and is then spent, so one message never proves two attempts. No match counts as not delivered.
- **A record without the new field** was written only after a successful send, so it counts as delivered. Questions already asked twice before this version drop out of the first note after the install.
- **When the same words are a new question:** the owner confirmed the goal again or tapped something on the project (not "Ask for an update"); for parked and waiting projects also a new verdict; for "check in here" lines a new check-in.
- **Constitution check:** one run on the draft, 1 advisory note (why exactly two reports). Two is the owner's own rule of 2026-12-06, not a tuned value. A second run after the late arrivals were added, 2 advisory notes. (a) Only the sending machine credits a late note: the credit itself is replicated, and without one the question stands once more, the safe side. (b) 1,000 history rows: that is the size the history keeps in memory; on 2026-12-23 it reached back 11 days, and the busiest 24 hours had 235 rows, while the look-back needed is one day.
- **Which setting removes it?** None. Two reports is the owner's rule of 2026-12-06.

### Side-effects questions

1. **Over-block:** a note that truly failed waits for the next day. A question the owner did not see in two delivered notes is no longer repeated there; the project page keeps it.
2. **Under-block:** other senders can still submit a held message twice. A late note is not counted when another machine sent it, or when it went to the owner's direct chat; the question then stands in one more note.
3. **Level of abstraction:** the loop owns its cadence and its questions; the record it already wrote now says more.
4. **Signal vs authority:** no message is blocked. The loop decides only what it submits itself.
5. **Interactions:** the record is updated under the same key, so readers see one note. The limit on urgent messages reads its own kind of record.
6. **External surfaces:** the daily note in Telegram. No button changes; fewer lines and fewer copies. The one line before a pause now says "Nothing new needs you", because an unanswered question may have left the note.
7. **Multi-machine posture:** replicated, as before. An older machine drops the new field and counts an unconfirmed note as delivered.
8. **Rollback cost:** revert the commit. The old version ignores the new field.

### Self-action

unbounded-self-action: closure n/a. An existing repeat is removed; nothing new repeats.

### Seen before

- **Searched:** the function name in the history of both files; the sender's name in pull requests; the note's first line in the message history.
- **Found:** the pair of 2 December 2026; #4911 (21 December 2026) changed which questions agents answer, not how often the note goes out.
- **Differs:** the first change to when the note is recorded.

### Tests

Eight new unit test cases in `tests/unit/ChiefOfStaffLoop.test.ts`, one existing test adapted to the record written before the send. The first screen found a missing import in one of them; repaired. Four of the eight are the late arrivals: two on separate days, one late and one suppressed in both orders, and messages that prove nothing.

### Second-pass review

**Reviewer:** Operations, not the author. Its verdict on the frozen package is given with the hand-in.

## Member: One test file builds its git repository once

1. **Harm, and how often:** in `tests/unit/agent-worktree-reaper.test.ts`, 21 of 101 cases each build the same git repository with three worktrees: 12 git processes per case, about 434 in the whole file. That is about 240 git programs too many in every full run, and 7 to 9 seconds of this file's time, measured on one busy Mac on 23 December 2026.
2. **Smallest change:** real git builds the repository once; each case gets its own full copy.
3. **Left out:** the cases that ask the real GitHub program, and every other test file.

### Summary

Tier 1. `beforeAll` builds the repository as before. `beforeEach` copies it and points git's two link files for each worktree at the copy. No case and no expectation changed.

### Decision points

- **Why a copy and not a shared repository:** the cases delete worktrees and branches. A shared one would let a case see what an earlier one did.
- **Why the link files are rewritten:** git links a repository and its worktrees by absolute path. Left alone, a copy would work on the original.
- **Which setting removes it?** None. A revert removes it.

- **Which standard does it serve?** Testing Integrity: real git and the real tidy-up code are still what is tested, with the same cases. Only the repeated building of the same material goes.

### Side-effects questions

1. **Over-block:** none.
2. **Under-block:** if the copy were incomplete, the cases on merged, unmerged and changed worktrees would fail; they are the check.
3. **Level of abstraction:** inside the one test file.
4. **Signal vs authority:** none. It decides nothing.
5. **Interactions:** the original is removed after the last case, in the same way as each copy.
6. **External surfaces:** none.
7. **Multi-machine posture:** the same on every machine.
8. **Rollback cost:** revert the commit.

### Self-action

unbounded-self-action: closure n/a. No loop, timer or retry.

### Seen before

- **Searched:** open pull requests, the changes in work, and the lists of changed paths of issued changes.
- **Found:** nothing else that touches this file.

### Tests

The same 101 cases, passing on the old and the new form.

### Second-pass review

**Reviewer:** another session of Echo, not the author. Its reading is recorded with the hand-over.

## Member: Two tests no longer fail on a fixed time

### Three questions

1. **Harm removed, and how often:** eight failures between 12 and 23 December 2026, in checks of main and full runs. Six were saved by a second try. Two were in red full runs, each together with one other file: pull request 4737 (16 December) and 5014 (23 December).
   - job-mode limit: 3 failures (22 December and twice on 23 December), one of them in 5014.
   - worktree-reclaim check: 5 failures (12, 16, 16, 21 and 23 December), one of them in 4737.
2. **Smallest change:** the first test may take 120 seconds instead of 60; the second allows a pause as long as one removal takes in the same run, never less than the second it allows today.
3. **Left out on purpose:** all other failures of this week that happened once, or each time with another cause. Making the tests shorter is also left out.

### What is known and what is inferred

- Known, job-mode limit: the case waits twice through the shared wait helper, 20 and 30 seconds, which a loaded machine may stretch to 60 and 90. The case ended itself at 60. Alone it passed in 24 to 27 seconds. The full run allows 120; the check before a push allows 10, so the number has to stand in the case itself.
- Known, worktree-reclaim check: in a quiet run the longest pause is 50 to 70 milliseconds and a removal takes about 2 seconds. The five failures showed pauses of 1.1 to 3.6 seconds against a limit of 1. How long the removals took in those five runs was not recorded, so it is not proven that each would pass now.
- Known, from the kept reports of two runs on the faster test machine: the whole case takes 2.9 and 3.9 seconds there, so one removal may take less than a second. That is why the second stays as the lowest limit.
- Seen once by the author, not explained: in one of eight ordinary runs of the case one removal was missing from the records. It has nothing to do with the pause, and the run records since 12 December do not hold it. The test still fails on it, with the message of its own check.

### What changes

Members: job-mode limit, worktree-reclaim check.
- `tests/e2e/job-mode-instructions-lifecycle.test.ts`: the case has a limit of 120 seconds instead of 60.
- `tests/integration/agent-worktree-reclaim-live.test.ts`: the longest pause must be shorter than one removal takes in the same run, instead of shorter than one second. Where a removal takes less than a second, the second stays the limit.

### 1. Over-block

A pause as long as a whole removal on a busy machine still fails the second test, although nothing is wrong.

### 2. Under-block

A block of between one second and one removal (about 2 seconds on a quiet machine) is no longer seen by the second test. The harm it guards against is a removal carried out inside the server, and that lasts at least one removal. A job that never starts is reported by the first test after 60 to 120 seconds instead of 60.

### 3. Level-of-abstraction fit

Each time stood in one test, and that is where it is changed.

### 4. Signal vs authority compliance

No authority: two tests.

### 4b. Judgment-point check

No judgment: measured times and one fixed limit.

### 5. Interactions

None with each other: two files in two lanes.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

A good change is not refused because a machine was busy.

### Self-action
unbounded-self-action: no new loop, timer or retry.

### Simplest robust route
simplestRobustRoute: this is it: a fixed time says nothing on a busy machine; the thing itself does.

### 7. Multi-machine posture
machine-local BY DESIGN: the same files on every machine that runs the lanes.

### Team posture
No person's content is stored or shown.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the run records since 9 December 2026 for tests that failed again after their last change, the changes issued today, the shared helpers for waits under load, and the design document of the worktree removal
- **Found:** the helper that stretches waits, the limit of the end-to-end lane, the harm the design names (one removal inside the server would block it for about 3 seconds), and pull request 5015, which repairs two other tests of this kind
- **Differs:** the first test overrode the helper; the second did not wait for anything. Neither file is in pull request 5015.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-23; the answer is recorded in the pull request's description.
