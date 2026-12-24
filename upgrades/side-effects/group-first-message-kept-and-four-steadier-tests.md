# Side-Effects Review — Group: a first message is kept, and four tests are steadier

**Version / slug:** `group-first-message-kept-and-four-steadier-tests`

**Change class:** correction — corrects: observed: on 2026-12-24 at 09:59 the first message to a new session on a second machine was refused because a one-time question of Claude Code was open for a moment, and it was never delivered — surface: the first message of a new session; tests: two test files read the inbox every two seconds, and two write their stand-in scripts through the existing helper

1. **Harm, one per member:** (1) On 24 December 2026 at 09:59 a conversation was moved to another machine and its first message was lost, because the new session opened with a one-time question; a held message is tried again only at the next server start. (2) Two checks of main on 19 December needed three second tries, because the inbox was read only once a minute while the tests wait 30 seconds. (3) Three checks of main on 19 and 21 December needed a second try, because freshly written stand-in scripts started too late.
2. **Smallest change:** an open menu no longer ends the wait at once: the screen is read every half second for up to one minute, and the message is typed only when the ready prompt shows; two test files read the inbox every 2 seconds; two test files write their scripts with the helper of 23 December.
3. **Left out:** answering the question for the owner; trying a held message again later than one minute; the interval of the program itself, which stays at 60 seconds; longer limits in the tests. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The screen is read for up to one minute before the message is held | group-first-message-kept-and-four-steadier-tests.md | upgrades/side-effects/first-message-kept-and-four-steadier-tests.eli16.md |
| Two test files write their scripts through the helper | group-first-message-kept-and-four-steadier-tests.md | upgrades/side-effects/first-message-kept-and-four-steadier-tests.eli16.md |
| A failed read is made up for within the wait of the test | group-first-message-kept-and-four-steadier-tests.md | upgrades/side-effects/first-message-kept-and-four-steadier-tests.eli16.md |

The three members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one test run serves all three. Each can be undone alone, because no file is shared. Two members change test files only.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** none. The first concerns the start of a session, the other two the set-up of four test files.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** a session whose menu stays open is reported after one minute instead of at once. A start that waits for its first message can take up to one minute longer while a question stays open.
2. **Under-block:** a question that stays open longer than one minute still holds the message until the next server start or the next message. The four tests keep every expectation.
3. **Level of abstraction:** one time limit in the one place that already reads the screen; the interval and the scripts belong to the set-up of each test.
4. **Signal vs authority:** no new decision and no new permission. Nothing is typed into a question. See docs/signal-vs-authority.md.
5. **Interactions:** a session replaced under the same name during the wait does not get the old message; the new session brings its own.
6. **External surfaces:** the report about a held message comes after one minute instead of at once. Its words stay.
7. **Multi-machine posture:** each machine does this for the sessions it starts; it takes effect when that machine is updated.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored differently.

## Framework generality

The change is framework-agnostic: the wait is the same for claude-code, codex-cli, gemini-cli and the others; only the reading of the screen differs, and that is not changed.

## Self-action

unbounded-self-action: the wait ends after one minute, at most about 130 reads of a local screen, held by a test that measures it.

## Class-Closure Declaration

`unbounded-self-action`: closure guard, a fixed limit of one minute, held by a test that measures it in tests/unit/inject-refuses-menu-pane.test.ts. The two test members add no repeat in the program.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** the check that refuses a menu was built after an Enter had answered a menu and ended a session; #4976 repaired the first message of restarted Codex conversations.
- **Differs:** those changes decide when not to type; this one lets the message through once the reason has gone.

## Constitution check

Checked once for each change on 24 December 2026, all three runs completed. First message: four possible findings, answered in the record; named as open is that a message still held after one minute waits for the next server start or the next message, as today. Inbox tests: one point, accepted: a repeat must not hide the unexplained failed reads; the status that both tests print counts every one. Stand-in scripts: no point.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. It read all three members, among them `src/core/SessionManager.ts`. Its verdict on the combined commit is given with the hand-in.

## Member: A first message waits out a question

- **Harm removed.** On 24 December 2026 at 09:59 a conversation was moved to another machine to rehearse a takeover, and its first message was lost. The new session was asked a one-time question by Claude Code. The message was held, which is right, but a held message is tried again only at the next server start. The question was gone moments later and the session stood at an empty input line. Two later lines were each answered once. Counted that morning: 10 sign-ins on two machines have not been asked this question yet, 6 of them on the machine that steps in when the main one is away.
- **Smallest change.** An open menu no longer ends the wait at once. The screen is read every half second for up to one minute, and the message is typed only when the ready prompt shows, and only into the session it was meant for. One time limit, nothing new is stored.
- **Left out on purpose.** Answering the question for the owner; trying a held message again later than one minute; and the other place that presses a key when text stays in the input box.

### Over-block and under-block

A session whose menu stays open is reported after one minute instead of at once. A start that waits for its first message can take up to one minute longer while a question stays open, also in the one-by-one recovery at a server start. A question that stays open longer than one minute still holds the message until the next server start or the next message.

### Failure modes

If the session is replaced by a new one of the same name during the wait, the old message is not typed: the new session brings its own. If the session ends during the wait, its screen can no longer be read; the message is refused after three seconds and stays recorded, as today. The check at the moment of typing is unchanged.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, a fixed limit of one minute, held by a test that measures it in tests/unit/inject-refuses-menu-pane.test.ts.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

Each machine does this for the sessions it starts. It matters most on a machine that takes a conversation over. It takes effect on a machine when that machine is updated.

### Team posture

There is no new permission.

### Rollback cost

Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** the history of the first-message check and open changes that touch the same file.
- **Found:** the check that refuses a menu was built in August and December 2026 after an Enter had answered a menu and ended a session. #4976 of 23 December repaired the first message of restarted Codex conversations.
- **Differs:** those changes decide when NOT to type. This one lets the message through once the reason has gone.

### Constitutional review

One run on this record on 24 December 2026, completed, four possible findings. After it and after the reading the limit was shortened from two minutes to one, and a check was added that the session is still the same one.

- **Judgment Within Floors.** Why one minute. The question seen on 24 December was gone within a second or two. One minute is far above that and still short enough that the report about a held message comes soon. A message that becomes possible later is treated as every held message is today.
- **Accepted Intake Must Drain.** Right, and older than this change: after the limit a held message waits for the next server start or the next message, and it is reported. This change makes that case rarer. A later retry would need to know that the message was not answered in another way in the meantime, so it is left out and named here.
- **No Unbounded Loops.** The loop ends after at most about 130 reads of a local screen. It is the same read, at the same rate, that the wait for the prompt already uses.
- **Verify the State, Not Its Symbol.** The three seconds for an unreadable screen exist today and are not changed.

### Second-pass review

**Reviewer:** Ladder Operations, and before it an independent reader, a separate Claude agent; neither wrote the change

**Verdict:** PASS on the code from both, by reading. Neither ran a test. Operations read the final code, with the check that was added after the first reading.

**simplestRobustRoute:** a time limit in the one place that already reads the screen; no second place that retries.

1. It found no new way to type into an open question. The screen is read again right before typing, as before.
2. Repaired after the reading: a session replaced under the same name during the wait could get the old message as well as its own. The wait now stops when the session is another one, and a test covers it.
3. The limit was shortened from two minutes to one, because some callers wait for the first message and one notice comes after three minutes.
4. It found no other test that shows an open question and expects an immediate refusal.
5. Named, not a hold: a second message sent while a question is open is typed without this check, as today.

### Framework generality

The change is framework-agnostic: the wait is the same for claude-code, codex-cli, gemini-cli and the others; only the reading of the screen differs, and that is not changed.

## Member: Two more tests use the shared stand-in script

### Three questions

1. **Harm removed, and how often:** three checks of main needed a second try: cartographer-eventloop-worker twice on 19 December (00:06 and 09:04 PT) and resume-follows-account-dead-pane-e2e on 21 December 14:57 PT. In the first the git stand-in had not started within 10 seconds; in the second the first call through the fresh tmux wrapper found no session, and the program gives such a call 5 seconds.
2. **Smallest change:** both files write their scripts with writeStandInScript, the helper of 23 December. No limit and no expectation changes.
3. **Left out on purpose:** a longer limit, which would cost the first file about 20 seconds in every run; the macOS setting that would switch the check off.

### What is known and what is inferred

- Known: the messages, and that macOS checks every new executable file at its first start, one after the other for the whole machine. Measured on 24 December: behind 60 new files the shared script starts in less than a third of the time.
- Inferred: that this check held the two scripts up.
- Not covered: the first use of the shared script in each part of a run is still checked once.

### What changes

- `tests/integration/cartographer-eventloop-worker.test.ts` and `tests/e2e/resume-follows-account-dead-pane-e2e.test.ts`: the stand-in scripts, as named above.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

None new. Every expectation of the two files stays as it is.

### 3. Level-of-abstraction fit

The helper holds the rule; the two files only call it.

### 4. Signal vs authority compliance

No authority: a test file only.

### 5. Interactions

None. Each script keeps its own path, arguments, process number and exit code.

### 6. External surfaces

None. Nothing the owner sees or taps changes.

### Self-action

unbounded-self-action: no repeat; a file is linked instead of written.

### Simplest robust route

simplestRobustRoute: this is it: the existing helper, called where the two files wrote their scripts. No new code.

### 7. Multi-machine posture

machine-local BY DESIGN: a test keeps its files in a temporary folder of its own run and removes them at the end; nothing is there to share.

### Team posture

No person's content is involved.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the test log since 1 December and the history of this file on main
- **Found:** #5018 of 23 December, which brought the helper; three more files with the same cause, which landed in #5086 of 24 December.
- **Differs:** that part stays as it is; only the files named above are adjusted.

### Constitutional review

The review of the constitution, run once on 24 December 2026 on this record, raised no point.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.

## Member: Two inbox tests read every two seconds

### Three questions

1. **Harm removed, and how often:** two checks of main on 19 December (06:19 and 09:04 PT) needed second tries, three in all: once feedback-factory-drain-lifecycle with "ticks=1 lastError=fetch-failed", and twice feedback-execute-lifecycle, whose inbox stayed unread for 30 seconds.
2. **Smallest change:** both files let the program read the inbox every 2 seconds. It was every 60, while the files wait 30: after one failed read there was no second one in time.
3. **Left out on purpose:** the program, which repeats a failed read in its next round and keeps its 60 seconds; the two other feedback files with the same interval, which had no second try.

### What is known and what is inferred

- Known: the first read failed with "fetch failed" in the drain test, and only one round had run.
- Inferred: the same for the two misses of the execute test; its message is cut off before the error.
- Not known: why a call to a local test server fails now and then.

### What changes

- `tests/e2e/feedback-factory-drain-lifecycle.test.ts` and `tests/e2e/feedback-execute-lifecycle.test.ts`: the interval, as named above.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A single failed read no longer turns these files red; the status they print still counts it. If reading keeps failing, both are red after the same 30 seconds.

### 3. Level-of-abstraction fit

The interval belongs to the set-up of each test.

### 4. Signal vs authority compliance

No authority: a test file only.

### 5. Interactions

None. A round that is still running is not started a second time; the program sees to that.

### 6. External surfaces

None. Nothing the owner sees or taps changes.

### Self-action

unbounded-self-action: the interval ends with the test server; rounds never overlap.

### Simplest robust route

simplestRobustRoute: this is it: one number in each of two files.

### 7. Multi-machine posture

machine-local BY DESIGN: a test keeps its files in a temporary folder of its own run and removes them at the end; nothing is there to share.

### Team posture

No person's content is involved.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the test log since 1 December and the history of this file on main
- **Found:** #4612, which made one of the files wait for the inbox, and #4751, which made both print its state. That printout showed the cause.
- **Differs:** that part stays as it is; only the files named above are adjusted.

### Constitutional review

The review of the constitution, run once on 24 December 2026 on this record, raised one point: a repeat must not hide the unexplained failed calls. Accepted. The status that both tests print counts every failed read. The cause stays an open item of the project Scaling the Test Line, with the three sightings so far.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.
