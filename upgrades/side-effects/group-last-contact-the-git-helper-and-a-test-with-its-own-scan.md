# Side-Effects Review — Group: last contact for silent machines, the git helper, and a test with its own scan

**Version / slug:** `group-last-contact-the-git-helper-and-a-test-with-its-own-scan`

**Change class:** correction — corrects: observed: on 2026-12-24 two machines of an agent that were in contact within two minutes had stamps of 18 and 21 December in its machine list, and a stamp older than seven days bars their conversations from moving; in the 7 days to 24 December the watchdog stopped Claude Code's own git helper 13 times — surface: the release of conversations held by a machine that went silent; session watchdog, stuck-command check

1. **Harm, one per member:** two of four other machines had stamps of 18 and 21 December in the machine list while in contact within two minutes (24 December 2026); after seven days such a stamp keeps a lost machine's conversations from moving. In the 7 days to 24 December the watchdog stopped Claude Code's own git helper 13 times in 9 sessions, and about 94 percent of the commands it asked a model about on one machine in a day were this helper. A test about removing old work folders failed in two runs in two days (23 December at 23:53 and 24 December at 08:22 PT), because it asked a busy machine which programs use a folder.
2. **Smallest change:** one small function and the one place that asks read the saved time of the last direct contact; one check in the watchdog's scan knows the helper; one test answers two process scans itself.
3. **Left out:** each member's own list is in its section below. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The saved time of the last direct contact is read in place of the stamp in the machine list | group-last-contact-the-git-helper-and-a-test-with-its-own-scan.md | upgrades/side-effects/last-contact-the-git-helper-and-a-test-with-its-own-scan.eli16.md |
| One check knows the helper by its exact start and its place directly under the session | group-last-contact-the-git-helper-and-a-test-with-its-own-scan.md | upgrades/side-effects/last-contact-the-git-helper-and-a-test-with-its-own-scan.eli16.md |
| A test answers two process scans itself; one new case keeps the real scan | group-last-contact-the-git-helper-and-a-test-with-its-own-scan.md | upgrades/side-effects/last-contact-the-git-helper-and-a-test-with-its-own-scan.eli16.md |

The three members share no file. Each was read alone by somebody other than its author. They are tested and landed together, so no version with only some of them exists.

## Decision points

- **Why together:** one test run serves all three. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** none. The first changes which time a release of conversations looks at; the second changes which commands of a session are judged; the third changes one test and no program.
- **Which setting removes it?** None.

## Framework generality

The first member sits between the servers of one agent and has no branch on claude-code, codex-cli or gemini-cli. The second names one command that only Claude Code starts; sessions of the other frameworks are judged as before. The third is a test only.

## Side-effects questions

1. **Over-block:** a machine never heard from directly is still refused, as before.
2. **Under-block:** a command that copied the helper's exact start and its place under the session would run on until it ends by itself. The new test case does not notice a scan that never answers, because that reads as in use too.
3. **Level of abstraction:** the time is read from the saved contact that exists already; the check stands in the scan that chooses the commands.
4. **Signal vs authority:** no new authority. The other conditions of a move must still hold, and the watchdog only leaves something alone.
5. **Interactions:** see above and each member's section.
6. **External surfaces:** none.
7. **Multi-machine posture:** the first member is a multi-machine repair and reads this machine's own saved contacts. The second works on each machine for its own sessions. The third is a test.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Self-action

unbounded-self-action: no loop, timer or retry is added.

## Class-Closure Declaration

unbounded-self-action: closure n/a, for the reason above.

## Seen before

- **Searched:** the history of the release engine and of the machine list's stamp; the history of the watchdog's scan; the earlier red runs of the cleanup test (2026-12-24).
- **Differs:** see each member's section.

## Constitution check

Each change had its own run on 24 December 2026. Answers, with no change of direction:

- **Judgment Within Floors (both):** the seven days and the refusal of a machine never heard from stay, because two machines answering one person would be worse. The watchdog's judge had no better knowledge of the helper: it sees the same command line, and it was wrong 13 times in a week.
- **Verify the State, Not Its Symbol (both):** a contact proves the machine was there, not that each address is current; every address is tried and the other conditions must hold too. The helper is known by two facts, its exact start and its place under the session.
- **Bug-Fix Evidence Bar (first):** partly open, and said so: a real move has not been seen.
- **Framework-Agnostic (second):** the scan already holds a fixed list of commands of several tools; this is one more.
- **Testing Integrity (second):** the case runs the real scan with the process list replaced. After the install the stopped helpers are counted on a real server.
- **The cleanup test (third), two remarks:** the new case does not notice a scan that never answers; that stands in the record. The program's limit of 15 seconds rejected a scan of 15.9 seconds, but then it keeps the folder and tries again, so nothing is changed there.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: A silent machine's addresses are judged by its last contact

- **Harm:** when a machine goes silent, its conversations move to another one only if its known addresses are recent. That was read from the time stamp in the machine list. For another machine that stamp is written when its entry changes, not when it is heard from (only a shared git copy of the list carries newer ones). So a machine in daily contact can carry an old stamp, and after seven days its conversations never move. On 24 December 2026 two of four other machines had stamps of 18 and 21 December while in contact within two minutes. On 20 December the laptop was away for about 19 hours and no conversation moved; that the stamp was the cause that night is likely, not proven.
- **Smallest change:** the time of the last direct contact, which is already saved and survives a restart, is read in place of the stamp. One small function and the one place that asks.
- **Left out on purpose:** the other conditions for a move, the waiting time before one, and the switch between practice and live.

### Summary of the change

The age of a silent machine's addresses is read from the last direct contact. Tier 1, two runtime files, about 15 lines.

### Decision-point inventory

One condition over stored facts: in the list, not revoked, heard from directly within seven days.

### 1. Over-block

A machine never heard from directly is refused, also if its stamp is new.

### 2. Under-block

More silent machines pass this condition; all other conditions stay.

### 3. Level-of-abstraction fit

Simplest sound route: the contact time is already saved for the machine list; the engine's input now reads the same record.

### Framework generality

The change is framework-agnostic: it reads a contact time and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The saved contacts had been for display only; the comment there now names this second use. They still never make a machine count as present and never choose where work goes.

### 6. External surfaces

No route and no field changes.

### 7. Multi-machine posture

This is a multi-machine repair. Only the machine that holds the lease moves a conversation, as before, and it uses its own record of contacts. An agent on one machine is not affected.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An old stamp in the list no longer keeps the conversations of a silent machine from moving.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/unit/StaleOwnerReleaseEngine.test.ts.

### Seen before

- **Searched:** the history of the release engine, of the machine list and of the saved contacts; open changes that touch the same files.
- **Found:** #3532 of 21 November 2026 let conversations move from a machine that has left the list. It does not touch machines that are still in it.
- **Differs:** this one repairs the age test for machines in the list.

### Constitution check

One run on this record, completed, three possible violations. After it only one sentence in the conclusion was made narrower.

- **Judgment Within Floors.** The seven days and the refusal of a machine never heard from are present rules and stay. Moving the conversations of a living machine would let two machines answer one person, so refusing is the safe side.
- **Verify the State, Not Its Symbol.** Right as a limit: a contact proves the machine was there, not that each of its addresses is current. It is still nearer to the fact than a stamp that changes when an entry is edited. The move itself does not rest on it: every address is tried, and the other conditions must hold too.
- **Bug-Fix Evidence Bar.** Partly open, and said so. The old stamps were seen on the real machines. The tests show the old case moving and the refused cases staying. A real move has not been seen; it is tried on a test conversation when this version is installed, and until then the takeover stays in practice mode.

### Second-pass review

**Reviewer:** an independent reader, a separate Claude agent that did not write the change

**Verdict:** PASS on the code, by reading. It ran no test.

1. The stamp of another machine is written when its entry changes. Added to the papers after the reading: a shared git copy of the list can carry newer stamps.
2. Every direct contact is saved, the first one at once and then at most once a minute. A restart can lose about a minute of seven days.
3. No new way to move a conversation from a machine that is alive: the other conditions are unchanged.
4. A machine known only through the git copy, never contacted directly, no longer passes. Refusing is the safe side.
5. A comment in src/core/MachinePoolRegistry.ts still calls the saved contact "display only". It is left as it is; the comment in the store itself names the second use.

Tier 1. Runtime files: src/core/StaleOwnerReleaseEngine.ts and src/commands/server.ts. A comment in src/core/MachineEvidenceStore.ts and a text in src/data/state-coherence-registry.json say what the saved contacts are used for. Test files: tests/unit/StaleOwnerReleaseEngine.test.ts.

- **Harm removed.** When a machine goes silent, its conversations move to another one only if its known addresses are recent. That was read from the time stamp in the machine list. For another machine that stamp is written when its entry changes, not when it is heard from (only a shared git copy of the list carries newer ones). So a machine in daily contact can carry an old stamp, and after seven days its conversations never move. On 24 December 2026 two of four other machines had stamps of 18 and 21 December while in contact within two minutes. On 20 December the laptop was away for about 19 hours and no conversation moved; that the stamp was the cause that night is likely, not proven.
- **Smallest change.** The time of the last direct contact, which is already saved and survives a restart, is read in place of the stamp. One small function and the one place that asks.
- **Left out on purpose.** The other conditions for a move, the waiting time before one, and the switch between practice and live.
- **Over-block.** A machine that was never heard from directly is refused, also if its stamp in the list is new. Its addresses would then rest on nothing this machine has seen. That also holds for a machine whose stamp arrives only through a shared git copy of the list; before, such a stamp could count.
- **Under-block.** More silent machines now pass this one condition. All others stay: silent long enough, reached at none of at least two addresses, most machines present, this machine itself connected, and no recent action by the silent one.
- **What the operator sees.** Nothing in practice mode except that the record names a move it would have made. Live, the conversation answers from another machine.
- **Layer and authority.** The change corrects an input. The engine that decides, its limits and its switch are not changed. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is a multi-machine repair. Only the machine that holds the lease moves a conversation, as before, and it uses its own record of contacts. An agent on one machine is not affected.
- **External surfaces.** No route and no field changes.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the release engine, of the machine list and of the saved contacts; open changes that touch the same files.
- **Found:** #3532 of 21 November 2026 let conversations move from a machine that has left the list. It does not touch machines that are still in it.
- **Differs:** this one repairs the age test for machines in the list.

### Constitution check

One run on this record, completed, three possible violations. After it only one sentence in the conclusion was made narrower.

- **Judgment Within Floors.** The seven days and the refusal of a machine never heard from are present rules and stay. Moving the conversations of a living machine would let two machines answer one person, so refusing is the safe side.
- **Verify the State, Not Its Symbol.** Right as a limit: a contact proves the machine was there, not that each of its addresses is current. It is still nearer to the fact than a stamp that changes when an entry is edited. The move itself does not rest on it: every address is tried, and the other conditions must hold too.
- **Bug-Fix Evidence Bar.** Partly open, and said so. The old stamps were seen on the real machines. The tests show the old case moving and the refused cases staying. A real move has not been seen; it is tried on a test conversation when this version is installed, and until then the takeover stays in practice mode.

### Framework generality

The change is framework-agnostic: it reads a contact time and has no branch on claude-code, codex-cli or gemini-cli.

## Member: The watchdog leaves Claude Code's own git helper alone

In the 7 days to 24 December the watchdog stopped Claude Code's own git helper 13 times in 9 sessions, and on one machine a model was asked about 2,500 times a day whether it is stuck.
One check in the scan knows the helper by the fixed start of its command and its place directly under the session.
Left out: any change to the judge, its model or its time limits, and any rule for other commands; the idle check after a compaction, which still counts this helper as an active child, is a matter of its own.

### Summary of the change

Tier 1. The scan in `src/monitoring/SessionWatchdog.ts` skips a child of the session's own process whose command starts with the fixed text of Claude Code's file-watcher wrapper, and what runs below it, with the set the scan already uses for a protected test run.

### Decision-point inventory

One deterministic exception before the existing judge. The judge, its prompt and the escalation steps are unchanged.

### 1. Over-block

Less is stopped than before, and nothing new.

### 1b. Simplest robust route

An entry in the existing list of excluded commands would cover the wrapper but not the git process below it, whose own command line says nothing about the helper; it was about a third of the calls. Remembering the answer by process number is what the code did, and each new copy has a new number.

### 2. Under-block

If this helper itself hangs, the watchdog no longer stops it. It ends when its session closes its input. If a later Claude Code changes the text, the helper is judged as before this change.

### 3. Level-of-abstraction fit

The check stands in the scan, beside the other commands that are left alone.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the watchdog keeps its authority to stop commands. This narrows it by one exactly named command.

### 4b. Judgment-point check

No judgment by a model is added; most of one model's calls fall away.

### 5. Interactions

The set of protected processes is made new at each poll, so nothing is remembered between polls. A stuck command beside the helper is still found in the same poll.

### 6. External surfaces

None. The notice about a stopped command keeps its text.

### 6b. Operator-surface quality

Unchanged.

### 6c. Delight the user

A wrong notice about a stuck command no longer comes for this helper.

### 7. Multi-machine posture

Each machine watches its own sessions. No message between machines changes.

### 8. Rollback cost

A revert. Nothing is stored.

### Self-action

None is added.

### Related work

#5032 and #5019 left other waiting commands alone in the same scan.

### Seen before

Yes: the scan learned several long-running commands one by one. This one is started by Claude Code itself and had no entry.

### Class-Closure Declaration

unbounded-self-action: n/a, no loop, timer or retry is added; the watchdog acts less often.

### Tests

One unit case runs the real scan: three copies of the helper with new process numbers, three polls each, are never judged. The same text deeper in the tree, a direct child that only contains it, and a stuck command beside it are all judged. No integration or e2e test is added: no route, setting or stored data changes.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author, 08:20 on 24 December. No fault found. It checked that the scan always lists parents before their children, so the git process is covered whatever its number, and that all 23 rows with this wrapper in the watchdog's own record begin with the fixed text. Its remark: the check for a session that is idle after a compaction still counts this helper as an active child, as before this change.

### Constitution check

One run at 08:21 Pacific on 24 December on the side-effects record, 112 standards, four advisory findings, no change to the code made.

- **"Framework-Agnostic":** the scan already holds a fixed list of commands of several tools, Claude Code's shell start among them. One more name there is smaller than a new way through the adapters for one text.
- **"Verify the State, Not Its Symbol":** two facts are needed, the exact start of the command and its place directly under the session's own process. Nothing else in our record of stopped commands has that start. If both were imitated, one command would run on until it ends by itself.
- **"Judgment Within Floors":** the judge had no better knowledge: it sees the same command line, and it was wrong 13 times in a week. The helper uses no model and ends when its session closes its input.
- **"Testing Integrity":** the case runs the real scan with the process list replaced. The existing integration and e2e cases of the watchdog run unchanged. After the install the model calls and the stopped helpers are counted on a real server.

## Member: A cleanup test no longer lists the whole machine

### Three questions

1. **Harm removed, and how often:** two red runs in two days: main's check on 23 December 2026 at 23:53 PT and the screen of a group on 24 December at 08:22 PT, one case of agent-worktree-reaper-generated-files each. The second one held the group back and cost a repeated screen.
2. **Smallest change:** the test answers the two process scans itself ("no process works here"), through the two inputs that the unit tests of the same program use. All three cases share the one place. One small new case keeps the real scan.
3. **Left out on purpose:** the program and its limit of 15 seconds. When the scan takes longer, the program keeps every checkout, which is the safe side, and tries again at its next round. Also left out: a longer limit only for this test, which would keep it dependent on what else the machine does.

### What is known and what is inferred

- Known: in the red screen the refusal was "final re-check: working-folder scan failed"; the case took 21.8 s, and 1.6 s in the green screen of the same head 14 minutes earlier.
- Known: the program ends its `lsof` call after 15 s. Three such calls on the same machine under load took 15.9, 14.7 and 4.6 s.
- Inferred: the red of 23 December has the same cause. Its first case said "keep" instead of "reap-eligible", which an unanswered scan also gives; the reason was not printed.
- The new case makes the real `lsof` call once and asks whether the folder this test process works in is in use. It turns red if the program misreads the answer. It cannot tell a call that never answers from a loaded machine: both read as "in use", and then the program keeps every checkout.
- Tried on the installed program on 24 December: the own folder read as in use, after 4.7 s.

### What changes

- `tests/integration/agent-worktree-reaper-generated-files.test.ts`: two inputs in the helper `deps`, two comments, and one new case at the end.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

The three removal cases no longer make the real `lsof` and `ps` calls; the new case makes the `lsof` call, and no test here makes the `ps` call. What the program does with their answers is held by the unit tests: a process in the checkout, a process that names it, and a scan without an answer.

### 3. Level-of-abstraction fit

The helper serves all three cases of the file.

### 4. Signal vs authority compliance

No authority: test files only.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

The file gets faster, because it lists every process of the machine once instead of several times.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
unbounded-self-action: no loop, timer or retry.

### Simplest robust route
simplestRobustRoute: this is it: two inputs that exist already.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the log of all test runs since 7 December, the changes of this file on main, and the unit tests of the same program
- **Found:** #4813 of 19 December gave the checkouts of this test unique names, because the same process check had matched another process on the machine
- **Differs:** that repair kept the real scan and removed a false match. This one removes the scan itself, whose time depends on the machine.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.
