# Side-Effects Review — Group: the record names who makes the short calls, and six unused modules go

**Version / slug:** `group-short-calls-get-a-name`

**Change class:** correction — corrects: observed: in six five-minute windows on 24 December, 28 of 70 seconds of standstill had no named caller in logs/sync-calls.jsonl — surface: the five-minute line in logs/sync-calls.jsonl names twenty callers and, in shortTop, who makes the short calls

1. **Harm, one per member:** (1) In six five-minute windows on 24 December 2026 the server of one agent stood still for 70 seconds on average, and for 28 of them its own record named no cause. (2) Six modules of April 2026 were never called by any code. No failure is claimed for them; they cost reading, compiling and testing on every full run, 1,987 lines with their tests and pages.
2. **Smallest change:** the five-minute line of the record also names who makes the calls under one millisecond, from about one in 200 of them, and lists twenty callers instead of ten; and the six files go, with the tests that load nothing else and their names in lists and pages.
3. **Left out:** naming every short call, a new setting, a page, and any repair of what the record then shows; a check for a sign of life of a started session, for which no case was counted; and the clean-up of the folder `.instar/worktrees/`, which its owner takes over separately. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| An estimate in one existing log line; nothing is repaired by it | group-short-calls-get-a-name.md | upgrades/side-effects/short-calls-get-a-name.eli16.md |
| Only a removal; the parts that do this work today stay | group-short-calls-get-a-name.md | upgrades/side-effects/short-calls-get-a-name.eli16.md |

The two members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both are small and independent. One test run serves them, and each can be undone alone.
- **What is run:** the own tests of the members, the newer tests that name their files, and the tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none. The record of standstills never loaded one of the removed files.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing is blocked.
2. **Under-block:** a caller that makes very few short calls can be missing from a line of the record; a single slow call has its own line, as before.
3. **Level of abstraction:** one existing log line gets a part more; the removal takes away files that no code calls.
4. **Signal vs authority:** the record is a signal and decides nothing. See docs/signal-vs-authority.md.
5. **Interactions:** the router keeps one start for each thread, and the cleaner of work copies that agents make stays as it is.
6. **External surfaces:** none.
7. **Multi-machine posture:** machine-local by design: each server records its own standstills. The removed files stored nothing.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Framework generality

Neither change has a branch on claude-code, codex-cli or gemini-cli. The removed guard was to look after sessions that another agent's message starts; it was never connected for any of them.

## Self-action

unbounded-self-action: no controller, timer, retry or job is added. The naming is bounded to about one in 200 short calls.

## Tests

- Record: on the old source the 3 new cases fail, as planned; with the change 439 of 439 cases in 12 files pass.
- Unused modules: nothing fails without the change, because it repairs nothing. On the tree joined with main 812 unit cases in 23 files, 31 integration cases in 5 files and 12 end-to-end cases in 3 files pass, none skipped.

## 6b. Operator-surface quality

No screen, button or text changes.

## 6c. Delight the user

Nothing changes for a user today. The record shows sooner why a server is slow at times, and there is less code to read and to test.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new starts or repeats.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** the record of blocking calls names the longer ones; the router and the cleaner of work copies do today what the removed modules had planned.
- **Differs:** the short calls had no name, and the six files were never connected.

## Constitution check

Checked once for each change on 24 December 2026, every run completed. Record: one advisory point, the sample of one in 200 and the list of twenty rest on a calculation; it is written down, and both are constants that can be changed after the first lines. Unused modules: one point, who may see or act; answered, the files never ran and gave nobody a view or a right.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The record of standstills names who makes the short calls

On 24 December the server of one agent stood still for 70 seconds in every five minutes on average, and for 28 of them its own log named no cause.
The five-minute line of that log now also names who makes the calls under 1 ms, from about one in 200 of them, and lists twenty callers instead of ten.
Left out: naming every short call, a new setting, a page, and any repair of what the log then shows.

### Summary of the change

Tier 1. `src/monitoring/SyncCallRecorder.ts` and the sentence that explains its log to the agent. A short call lowers a counter of its function; at zero the caller is read from the stack, as for a longer call, and counted 200 times. The next step is random between 1 and 399.

### Decision-point inventory

None. The record is a signal and decides nothing.

### 1. Over-block

It blocks nothing.

### 1b. Simplest robust route

Naming every short call would read the stack about 2,000 times a second on the busy server; one in 200 makes about ten. A fixed step is simpler by one line, but a loop of the same length would always show the same caller. A higher number of listed callers alone would leave the short calls without a name.

### 2. Under-block

A caller with few short calls can be missing or be counted too high in one line; it evens out over several. `short` stays exact and is the figure to compare with. Calls that Node makes itself stay unseen, as before.

### 3. Level-of-abstraction fit

The sample is taken where the calls are counted already.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md this is a signal only.

### 4b. Judgment-point check

None.

### 5. Interactions

The number of calls and the time per function stay exact; only `shortTop` is estimated. A fault while naming is counted and never reaches the measured call, as before. The log keeps its size limit, so with longer lines it reaches back less far: roughly half a day in its two files, by calculation.

### 6. External surfaces

One new field in a local log line. No path, no argument and no content is written, as before.

### 6b. Operator-surface quality

No page and no message.

### 6c. Delight the user

A faster server, once the callers found this way are repaired.

### 7. Multi-machine posture

Each server writes its own log.

### 8. Rollback cost

A revert. Nothing reads the new field automatically.

### Self-action

None. One line every five minutes, as before.

### Related work

#5099, which added the five-minute line.

### Seen before

Two sessions met the same gap on 24 December.

### Class-Closure Declaration

n/a: no recurring defect class is claimed.

### Tests

Unit: the exact count with a fixed step, both callers in a loop as long as the step, each function by itself, and the older cases of the record. The start of the real server with the record on runs in the focused list. No integration case is added, because no route changes.

### Constitution check

One run at 19:49 Pacific on 24 December on the side-effects record and the patch, by the session for constitutional alignment, 112 standards, one advisory finding and no code change asked for. The governing standard is "Observability — you can't tune what you can't see".

- **"Judgment Within Floors":** the sample of one in 200 and the list of twenty rest on a calculation, not on a trial, and a rare caller can be missing. The calculation: about 550,000 short calls in five minutes give roughly 2,700 named ones, about ten a second. A caller with one percent of the calls is then named about 27 times. A rarer one can be missing from a line; since all short calls together are about 11 of 70 seconds, it costs little time, and a single slow call has had its own line since the record exists. If the first lines after the install show that the numbers are wrong, they are two constants.

### Second-pass review

**Reviewer:** Echo's session for operations, not the author, 19:51 on 24 December. It passed the code: naming cannot throw into the measured call, does not count itself and is not charged to the call; the estimate is honest in the long run and rough for small callers, about 20 percent off at 25 names. It asked for the sentence that tells the agent about the new field; that is in.

## Member: Six modules that nothing ever called are removed

### Three questions

1. **Harm removed, and how often:** no failure is claimed. Six modules were written in April 2026 and no code ever called them. Five were to guard a session that is started for a message of another agent; the sixth was to clean up leftover work copies. They cost reading, compiling and testing on every full run (1,987 lines with their tests and pages, 48 test cases).
2. **Smallest change:** delete the six files and the tests that load nothing else; take their names out of the lists and pages that hold them.
3. **Left out on purpose:** two things the old parts had planned and nothing does today: a check that a started session gives a sign of life in its first seconds (no case without one was counted), and the clean-up of `.instar/worktrees/`, which its owner takes over separately.

### What is known and what is inferred

- Known: NO PROTECTION IS TAKEN AWAY. A page of the documentation promised that the old ledger makes two sessions for one event impossible, but that ledger never ran. What does run is the ledger of message ids that have come in (`src/threadline/InboundIdLedger.ts`); it stays, and its tests are in the list of this change.
- Known: the owner of the message traffic and the owner of disk space each said on 24 December 2026 that the files may go.
- Known: THE LIVING PROTECTION for the old incident (a reply although no session had come up): `src/threadline/ThreadlineRouter.ts` starts one session per thread at a time (`pendingSpawns`), `src/threadline/InboundIdLedger.ts` takes each message id once, `src/threadline/ThreadlineReapRecovery.ts` picks up messages whose session ended.
- Known: its tests are `tests/unit/threadline/ThreadlineRouter.test.ts`, `tests/unit/a2a-inbound-id-ledger.test.ts` and `tests/e2e/threadline-reap-mid-processing.test.ts`.
- Known: work copies under `.worktrees/` are cleaned by `src/monitoring/AgentWorktreeReaper.ts`, which stays; only one sentence of its description changes.
- Known: the list of parts that take no protective action said of the old cleaner itself: constructed nowhere, nothing runs.
- Known: `startHeartbeatWriter` in the coordinator of several machines is something else and stays.

### What changes

- `src/threadline/`: `HeartbeatWatchdog.ts`, `HeartbeatWriter.ts`, `RelaySpawnFailureHandler.ts`, `SpawnLedger.ts`, `SpawnNonce.ts` are removed.
- `src/monitoring/WorktreeReaper.ts` is removed, and its line in `src/monitoring/guardManifest.ts`; `src/monitoring/AgentWorktreeReaper.ts` no longer names it.
- `tests/unit/threadline/`: the five test files of the spawn guard (43 cases) and `spawn-guard-incident-repro.test.ts` (4 cases), which plays the old incident on these modules only, are removed. The old cleaner had no test.
- `tests/unit/SqliteRegistry-wiring.test.ts`: one case and one list entry for the ledger go; every other store stays checked.
- `tests/whole-src-scan-tests.json`: the entry of a removed test goes.
- `docs/standards-backreference-infrastructure-baseline.json` and `scripts/lint-standard-code-backreference.mjs`: the two removed files leave the pinned list, and its size and fingerprint follow.
- `site/src/content/docs/`: the sections and names of the six modules go from two pages.

### 1. Over-block

None.

### 2. Under-block

None.

### 3. Level-of-abstraction fit

The files themselves.

### 4. Signal vs authority compliance

None. No check or permission goes away, because nothing ever asked these files.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

The router, the ledger of message ids, the recovery after an ended session and the living cleaner are not touched.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person can see changes.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: this is it: unused code is removed. Connecting it instead would put a second guard beside the one that works.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing runs on any machine that did not run before.

### Team posture
Who may see or act stays as it is. The removed files never ran inside the program and offered no list, page, address or right; so nothing becomes visible to anyone, nothing that was private is shared, and a person without access is refused in the same places as before.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the history of the files, their specifications, open changes on them, and both owners
- **Found:** the living code took another way and has its own tests
- **Differs:** nothing is rebuilt; the unused copies go.

### Constitution check

24 December 2026, 19:35 PT, on the final text: one run, completed, 112 standards, one point: who may see or act was answered only with 'not touched'. Answer: it is written out above, under the team.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). 2026-12-24: asked for; the answer is recorded in the pull request.
