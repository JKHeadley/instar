# Side-Effects Review — Group: links open again sooner, one note a day for a lasting fault, a last try for letters

**Version / slug:** `group-once-a-day-is-enough-for-a-lasting-fault-and-links-open-again-sooner`

**Change class:** correction — corrects: observed: on 29 December 2026 one unchanged fault of the shared conversations was written again and again, for hours; on 30 November 2026 a machine was back on the network at 21:16 and its outside address only at 21:20; after a longer outage the next try comes up to 15 minutes later; one pass over about 220 work copies took 80 to 95 seconds of processor time, ran every hour and once more after every server start, and removed nothing; on 2026-12-29 a letter between two sessions was given up although its receiver had been running again for two minutes — surface: the list of faults that an agent keeps and reads and every link to an agent that is opened from outside and AgentWorktreeReaper.timerPass and a letter reaches an agent whose session comes back within a few minutes

1. **Harm, one per member:** (1) An agent keeps a list of its last hundred faults. One fault of the shared conversations that simply lasted was written again and again, for hours, and pushed other faults out of that list. Beside it the log said that a saved change was waiting, also when none was. (2) After a network outage the links to an agent stay dead although the machine is back on the network. Seen on 30 November 2026: back at 21:16, address open at 21:20. The pause between two tries grows to 5 minutes and after the tenth try to 15, so after an outage of an hour a person can wait a quarter of an hour for a link that could open at once. (3) The cleaner for finished work copies looked through all of them every hour, and once more a quarter of an hour after every start of the server. On a computer with about 220 copies one pass took 80 to 95 seconds of processor time, seen on 29 December 2026, and removed nothing. (4) When the session a letter is meant for does not run, the server tries again for five minutes and then gives the letter up. The pauses between the tries double, so the next one fell behind the five minutes. A session that came back in the last minutes was never tried again, and its letter was given up while it was running.
2. **Smallest change:** (1) The time after which the same cause is written again goes from fifteen minutes to a day. A new cause, another machine or a return after a recovery is still written soon. The line about a waiting change looks first whether one is waiting. LIVE: on with the installation. (2) With a permanent address no pause between two tries is longer than two minutes. The temporary address keeps its 15 minutes after the first ten tries, because the provider limits how many new ones it gives out. LIVE: on with the installation. (3) The timers stay, but they start a pass only when the last complete one, as it stands on disk, is 24 hours old. A pass that broke off or stopped at its limit goes on at the next hourly look. LIVE: on with the installation. (4) One more try is made 30 seconds before the five minutes end, unless there was already one in the half minute before that moment. It is made before the end and not after it, because nothing is typed any more once the five minutes are over. LIVE: on with the installation.
3. **Left out:** (1) The fault itself, a shared record that cannot be opened while a machine is away: it has its own change. The other limits of this kind in the same file stay as they are. (2) Noticing at once that the network is back; it would need an own watcher for a gain of one minute on average. An installation with only a temporary address stays exactly as it is. (3) What the cleaner removes and keeps, its limit of 20 removals in one pass, its records, a pass that is asked for directly, and the practice pass of an agent whose cleaner may not remove anything yet. (4) The five minutes, the pauses before the last try, the words of the notice to the sender, and the rule that decides which session may get the letter. A letter to a session that stays away is given up as before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A notice that says the same thing comes once a day | group-once-a-day-is-enough-for-a-lasting-fault-and-links-open-again-sooner.md | upgrades/side-effects/once-a-day-is-enough-for-a-lasting-fault-and-links-open-again-sooner.eli16.md |
| A permanent address opens again within two minutes | group-once-a-day-is-enough-for-a-lasting-fault-and-links-open-again-sooner.md | upgrades/side-effects/once-a-day-is-enough-for-a-lasting-fault-and-links-open-again-sooner.eli16.md |
| The cleaner for finished work copies makes one complete pass a day | group-once-a-day-is-enough-for-a-lasting-fault-and-links-open-again-sooner.md | upgrades/side-effects/once-a-day-is-enough-for-a-lasting-fault-and-links-open-again-sooner.eli16.md |
| A letter gets one more try shortly before the server gives it up | group-once-a-day-is-enough-for-a-lasting-fault-and-links-open-again-sooner.md | upgrades/side-effects/once-a-day-is-enough-for-a-lasting-fault-and-links-open-again-sooner.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all are corrections, share no file and every file they change is equal on this release, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the notices a revert does. For the address a revert does. For the cleaner a revert does. For the letters a revert does.

## Side-effects questions

1. **Over-block:** No notice about a new cause is held back. No try for an address is refused that was allowed before. A pass is left out only when a complete one is younger than a day. No letter is refused or held back.
2. **Under-block:** A cause that lasts for days is written once a day. Whoever reads only the last hour of the log may not find it there; the list of faults still holds it. An address is still tried at fixed pauses, so up to two minutes can pass after the network is back. A pass that always runs out of time still comes every hour. A session that comes back after the last try, less than a minute before the end, still misses the letter; its sender is told, as today.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The notices are signals and stop nothing. No permission is touched by the address. The cleaner may remove exactly what it could remove before. Whether a letter may be typed is still decided where it was. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The lines that say why the shared record is not ready yet come as before, once for each change. The question about a backup way comes with the next failed try after its rest, now up to 2 minutes later instead of up to 15; the number of questions stays the same. The disk watch and the list of guards read the same marks as before and expect one pass a day already. The try is counted and stored before it is made, like every other one, so it is not repeated, also not after a restart of the server.
6. **External surfaces:** None for people; an agent reads its own list of faults; The provider is asked for the permanent address every 2 minutes during an outage; temporary addresses are asked for no more often in the long run; None for the cleaner: no page and no message changes; None to people for the letters; an agent can get a letter that was given up before.
7. **Multi-machine posture:** Each machine writes its own list; the cause names the machine that did not answer. Each machine looks after its own address. Each computer counts for itself, from the files on its own disk. The session a letter is typed into runs on this machine; letters to other machines have their own way.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the same line comes every fifteen minutes again; nothing new is stored. After a revert the pauses grow to 5 and 15 minutes again; nothing is stored. After a revert the cleaner runs every hour again; no record has a new form. After a revert the last look comes earlier again; no stored letter changes its form.

## Framework generality

The list of faults is kept by the server for every agent program alike. The server looks after its address, whichever agent program runs. The cleaner runs without a model, the same for every agent program. The server keeps and types the letters, the same for every agent program.

## Self-action

unbounded-self-action: each letter gets at most one try more; no loop and no timer is added.

## Tests

- The notices: on 29 December 2026, joined with that day's main branch: without the change exactly the five planned cases fail, four on their assertion; the fifth cannot run without the change, because it calls the new function directly. With the change the three changed files are green on a Mac and on a free Linux machine of GitHub, 10 cases, and the 136 files of its own list are green on a Mac: 1,484 cases, 1,479 passed, none failed and 5 are skipped, 3 because they need a voice tool and 2 because they are long trials that run only on request.
- The address: on 29 December 2026, joined with that day's main branch: without the change exactly the four planned cases fail, all on their assertion. With it the changed test file is green on a free Linux machine of GitHub, 33 cases, and with its neighbours on Windows, 7 files with 75 cases; the change's own list is green on a Mac: 55 files with 839 cases, 836 passed, none failed and 3 are skipped because they need a voice tool. No test opens a real outside address.
- The cleaner: without the repair but with the new test, joined with main, on the Mac mini on 29 December 2026: 8 of 9 cases of the test file pass and exactly one fails. With the repair, joined with main, on a Linux machine and the Mac mini on 29 December 2026: all 1472 cases of the 23 named files pass (1444 unit, 11 integration, 17 end to end), none skipped.
- The letters: on the release this change is built on, joined with the main line of that evening, without the change exactly the two new cases fail and the other 71 pass. With it the changed file passes with all 73 cases on a Mac and on Linux, and 63 test files ran on a Mac: 1216 cases passed, none failed, and 4 were left out by the tests themselves; none of the 4 concerns this change.

## 6b. Operator-surface quality

No page for the notices. No page for the address. No page for the cleaner. No page for the letters.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each letter gets at most one try more, inside the same five minutes and the same limit of ten tries. No loop and no timer is added. The upkeep of the shared conversations keeps its pace and writes fewer lines. The tries for a permanent address go on until it is open, as before, only at pauses of at most two minutes. The hourly look of the cleaner stays, and most looks now start nothing. Each letter gets at most one try more, inside the same five minutes and the same limit of ten tries.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** A lasting cause was written again every fifteen minutes. The pause between two tries grew to a quarter of an hour. A pass ran every hour, whether or not the last one was complete. The pauses doubled past the end of the five minutes.

## Constitution check

Checked for each change by 29 December 2026 (one check for the notices; two checks for the address; one check for the cleaner; one check for the letters), every run completed; every point is answered in the member's record: One completed check for the notices with one remark, answered in its record; the program was not changed, Two completed checks for the address with the same one remark, answered in its record; the program was not changed, One completed check for the cleaner against 113 standards with three points, all answered in its record, One completed check for the letters with three points, none of which changed the code, all answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A notice that says the same thing comes once a day

### Three questions

1. **Harm removed, and how often:** an agent keeps a list of its last hundred faults. One fault of the shared conversations that simply lasted was written again and again, for hours, and pushed other faults out of that list. Beside it the log said that a saved change was waiting, also when none was.
2. **Smallest change:** the time after which the same cause is written again goes from fifteen minutes to a day. A new cause, another machine or a return after a recovery is still written soon. The line about a waiting change looks first whether one is waiting.
3. **Left out on purpose:** the fault itself, a shared record that cannot be opened while a machine is away: it has its own change. The other limits of this kind in the same file stay as they are.

### What is known and what is inferred

- Known: after a recovery the same cause is written again at the earliest fifteen minutes after its last line. If it still stands then, it is written at the next look; if it has gone away before, it is not written.
- Known: a recovery means that the shared record became ready. One machine that comes back while another is still missing does not count as one.
- Known: after a restart of the server every cause is written once more, as today.

### What changes

- `src/server/ConversationGraphDefault.ts`: the longer time for the same cause, the look for a recovery once in every round of upkeep, and the name of the machine in the two causes about other machines.
- `src/server/ConversationGraphReplicationRuntime.ts`: the line about a waiting change only when one waits.
- Cases in `tests/e2e/conversation-graph-report-throttle-alive.test.ts`, `tests/integration/chat-placements-owner-move.test.ts` and `tests/integration/graph-peer-policy-blocked-planning.test.ts`.

### 1. Over-block

None: nothing is refused that was allowed before.

### 2. Under-block

A cause that lasts for days is written once a day. Whoever reads only the last hour of the log may not find it there; the list of faults still holds it.

### 3. Level-of-abstraction fit

At the one place through which all of these notices go.

### 4. Signal vs authority compliance

No permission is touched. The notices are signals and stop nothing.

### 4b. Judgment-point check

No judgment is made: the times only decide when a sentence that was already written is written again.

### 5. Interactions

The lines that say why the shared record is not ready yet come as before, once for each change. While it is not ready the waiting changes are now looked at but not handed on, as before.

### 6. External surfaces

None. Nothing new is asked of another machine or a model.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

Whoever looks for a fault finds it among different ones, not behind a hundred copies of the same.

### Self-action
It writes fewer lines. It does nothing else by itself.

### Simplest robust route
simplestRobustRoute: Required outcome: a lasting fault stays visible without hiding others. Failure prevented: a list filled with one sentence. Ruled out: writing it only once, because a fault of many days would then be forgotten. Guard: cases for the flood, the next day, a new cause, another machine and a return after a recovery.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine writes its own list of faults, as before. The cause names the machine that did not answer, so a second one is seen at once.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing new is stored. The times are kept in memory and start again with the server.

### Seen before

- **Searched:** the notices of the shared conversations and their limits; the landed changes to them in November and December 2026
- **Found:** the limit of fifteen minutes of 23 December 2026, after a warning that came every few seconds, and the one for the search for other machines of 28 November 2026
- **Differs:** those ended a flood of seconds. This one is slower and lasts for days, so the same limit still fills the list

### Constitution check

The check was run once, on 29 December 2026 at 15:18, and it completed, with one remark. The program was not changed.
(1) The day and the fifteen minutes are fixed, and an urgent or quickly changing fault could be delayed. ANSWER: a changing fault is not delayed: a new cause and another machine are written at once. Only a sentence that has already been written waits, and it stays in the list meanwhile. Nothing acts on how often the line comes, so no person and no repair waits for it. The fifteen minutes are the limit that has been there since 23 December 2026, after a warning every few seconds. To ask a model whether the same sentence should be written again would cost more than the sentence.

### Second-pass review

**Reviewer:** Codex Builder Two (non-author) read the whole difference and the source around it on 29 December 2026: PASS. The reader first asked for the return after a recovery to be told at once; the order was then changed to the boundary that stands under the known points. The reader ran the limit by itself with a controlled clock: silent after a recovery until fifteen minutes after the last line, then told, a new cause told at once, and the same cause again only after a day. The look for a recovery, the names of the machines and the look at the waiting changes passed the reading.

## Member: A permanent address opens again within two minutes

### Three questions

1. **Harm removed, and how often:** after a network outage the links to an agent stay dead although the machine is back on the network. Seen on 30 November 2026: back at 21:16, address open at 21:20. The pause between two tries grows to 5 minutes and after the tenth try to 15, so after an outage of an hour the person can wait a quarter of an hour for a link that could open at once.
2. **Smallest change:** with a permanent address no pause between two tries is longer than two minutes. The temporary address keeps its 15 minutes after the first ten tries, because the provider limits how many new ones it gives out.
3. **Left out on purpose:** noticing at once that the network is back; it would need an own watcher for a gain of one minute on average. An installation with only a temporary address stays exactly as it is.

### What is known and what is inferred

- Known: with a permanent address the ten first tries now take about 12.6 minutes instead of about 25. The temporary address is asked for just as often in them, only closer together, and in a long outage about once more in the first hour.
- Known: where a backup way is installed and its question to the owner was declined or not answered, the question rests for 1, 4 or 24 hours and then comes with the next failed try. That try now comes up to 2 minutes after the rest instead of up to 15. The number of questions stays the same, and the first question comes when it came before, after the first failed try.

### What changes

- `src/tunnel/TunnelManager.ts`: one limit for the pause of a permanent address, used in both places that wait; the slow tries skip the temporary address until its 15 minutes are over.
- `tests/unit/tunnel-manager-rewrite.test.ts`: three new cases with a false clock, and one older case that named the old pause.

### 1. Over-block

None: nothing is refused that was allowed before.

### 2. Under-block

An address is still tried at fixed pauses, so up to two minutes can pass after the network is back.

### 3. Level-of-abstraction fit

In the part that owns the address and both of its pauses; nothing else starts a try.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None: the two pauses are fixed. Two minutes is the longest wait we promise; 15 minutes stays where the provider sets a limit.

### 5. Interactions

The question about a backup way, the messages about a lost and a found address and the count of outages do not change. A permanent address that comes back is silent, as before.

### 6. External surfaces

The provider of the address is asked every 2 minutes for the permanent address during an outage. Temporary addresses are asked for no more often in the long run.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

Links open again soon after the network is back.

### Self-action
It keeps asking for its own address until it has one, as before, only at shorter pauses. It sends nobody a message for that.

### Simplest robust route
simplestRobustRoute: Required outcome: after an outage a permanent address opens within two minutes. Failure prevented: dead links on a machine that is online again. Ruled out: the same two minutes for a temporary address, because the provider refuses too many new ones. Guard: cases for an outage of 11 and of 21 minutes, and one that counts the requests for a temporary address.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine looks after its own address. Nothing is shared or sent between machines.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the history of the tunnel part, its tests and our notes on outages of the outside address
- **Found:** 4 December 2026, the repair that notices when a running connection ends by itself; and the 15 minutes themselves, set so that an agent would not stay without a link until its next restart
- **Differs:** those made sure that it is tried again at all; this is about how long the wait between two tries is

### Constitution check

The check completed twice on 29 December 2026. At 14:42 the text still held the answers of an older change by mistake; at 15:31 it read this text. Both runs made the same one remark: two minutes is a fixed limit, and the paper does not show why it is exactly this one. ANSWER: it is the pause between two automatic tries, and it stops, slows or refuses nobody; it only shortens a wait that was fixed before too, at 5 and 15 minutes. Two minutes is the longest wait that was promised to the owner. There is no case to weigh: the network is back or it is not, and the next try finds out. Asking more often would gain a person one minute at most. The load on the provider has its own limit: the temporary address, of which the provider gives out only so many, keeps its 15 minutes. The program was not changed.

### Second-pass review

**Reviewer:** Claude Builder One (non-author) read the code before the seal, on 29 December 2026: PASS on a4e20a1e. The shorter pause applies only when a permanent address is configured; only the slow tries skip the temporary one; a skipped round still arms the next try, and no two rounds overlap. No message to the owner is added. The reader asked for two facts to be named, the closer spacing of the first ten tries and the earlier return of an unanswered question; both stand under the known points.
Machine Stewardship (non-author) read the whole of both files with the providers, the notifier and the lifecycle beside them, on 29 December 2026: PASS on a4e20a1e. A try with the permanent name creates nothing new at the provider. Every failed start ends its connector before the next one, and rounds never overlap. No message is added.

## Member: The cleaner for finished work copies makes one complete pass a day

- **Harm:** The cleaner for finished work copies looked through all of them every hour, and once more a quarter of an hour after every start of the server. On a computer with about 220 copies one pass took 80 to 95 seconds of processor time, seen on 29 December 2026, and removed nothing. When the server started twice close together, two passes ran 15 minutes apart.
- **Smallest change:** the timers stay, but they start a pass only when the last complete one, as it stands on disk, is 24 hours old. Whether it was complete is read from the record of the run and its own report.
- **Left out on purpose:** what the cleaner removes and keeps, its limit of 20 removals in one pass, its records, a pass that is asked for directly, and the practice pass of an agent whose cleaner may not remove anything yet: that one still looks every hour.

### Summary of the change

Both timers of the cleaner now call one small step. While removal is live, it asks the runner for the end of the last complete pass; is that younger than 24 hours, it only loads the last report, so that the list of guards still shows that pass after a restart. Otherwise the pass runs as before. A day on which 61 copies become ready, the number the design paper counted, looks like this: the daily pass removes 20 and stops at its limit, the next three hourly looks remove 20, 20 and 1. These are four passes instead of 24 and more; the other hourly looks only read two small files.

### Decision-point inventory

When a pass counts as complete. The run and its report must carry the same number, the report must be the last one of the run, the list must have been readable, and no early stop may be named.

### 1. Over-block

A pass is left out only when a complete one is younger than a day.

### 2. Under-block

A pass that always runs out of time still comes every hour.

### 3. Level-of-abstraction fit

Simplest sound route: the timers of the cleaner. The rhythm is their job; whoever asks for a pass directly still gets one.

### Framework generality

No framework difference. The cleaner runs without a model.

### 4. Signal and authority

No new authority. The cleaner may remove exactly what it could remove before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added. A time and four fields are compared.

### 5. Interactions

The disk watch and the list of guards read the same marks as before. An interval of more than a day chosen by the owner stays; a shorter one no longer means more passes, only more looks.

### 6. External surfaces

None. No page and no message changes.

### 7. Multi-machine posture

Each computer counts for itself, from the files on its own disk.

### 8. Rollback cost

Revert the commit. No record has a new form.

### Conclusion

The cleaner does the same work with one pass a day in place of 24 and more. To be looked at two days after the installation on two computers: how many passes ran in a day, and whether the last report names an early stop.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. At most one pass at a time and 20 removals in a pass, as before. A path that failed three times is left out, as before.

### Evidence pointers

tests/unit/agent-worktree-reaper-out-of-process.test.ts, tests/unit/agent-worktree-reclaim-runner.test.ts. To be looked at two days after the installation on two computers: how many passes ran in a day, and whether the last report names an early stop.

### Seen before

- **Searched:** the cleaner, the program that starts its background run, the record of the run, the marks that tell the disk watch whether the cleaner is alive, the list of guards, and the settings.
- **Found:** the record of a run says "finished" also for a run that was stopped by force. So the report of the same run is read too: it must be the last one of that run, with a readable list and no early stop.
- **Found:** the disk watch calls the cleaner stopped only after two days, and the list of guards expects one pass a day. Neither relied on the hourly rhythm.
- **Used again:** both files exist already. No new record and no new setting.
- **Limit:** a pass that always runs out of time is never complete and comes back every hour, as before.
- **Limit:** the long design paper of November still tells of one pass an hour. Its plain overview now says what holds.

### Constitution check

One completed run on the record on 29 December 2026 at 16:54 Pacific, 113 standards, 3 possible points, answered here:

- **A pass that always runs out of time comes back every hour (No Unbounded Loops):** the point is right that such a pass is not slowed further. It is no new loop: until now every pass came back every hour, also after a complete one. The brakes stay: one pass at a time, an end by force after 15 minutes, 20 removals, and a path that failed three times is left out. A longer pause after a stopped pass would leave finished copies on a filling disk, which is the harm this cleaner exists for. Two days after the installation the last report of two computers is read for an early stop.
- **The proof in the shipped program (Bug-Fix Evidence Bar):** the fault was measured in the running program: a pass every hour and two passes 15 minutes apart after two starts. One case drives the real timers of the cleaner through several starts of the server and fails without the change; the red and the green run are listed in this record. Whether the installed program makes one pass a day can only be read after the installation, and the record says so as something still to be looked at.
- **Fixed numbers (Judgment Within Floors):** only the 24 hours are new. They come from the measurement: 80 to 95 seconds of processor time for a pass that mostly finds nothing. A day is also what the list of guards already expects, and half of the time after which the disk watch calls the cleaner stopped. The case that needs more is not refused: a pass that reached its limit goes on at the next hour. The limit of 20 removals and the three failures are older and unchanged.

### Second-pass review

**Reviewer:** Machine Stewardship, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. Both source files and the changed note in the registry were read whole. No finding that needs a change.
2. A restart neither starts a pass nor puts it off for good. The age comes from the disk: the record of the run and the report of the same run. Only a server that starts again every 15 minutes would never get to a pass, as before.
3. A pass that was stopped, was blind or reached its limit comes again at the next hourly look. The one case that would stay costly is a pass that always runs out of time; it is looked at two days after the installation.
4. The disk watch calls the cleaner stopped only after two days, so a daily pass raises no alarm. A time in the future counts as due.
5. This is a reading of the code. The test runs are listed apart.
6. After the pass one sentence was added to the plain overview of the design paper, and a paragraph in the long paper was taken out again. No source line and no test changed.

Tier 1. Runtime file: src/monitoring/AgentWorktreeReaper.ts, src/monitoring/agentWorktreeReclaimRunner.ts, src/testing/selfActionRegistry.ts (words only), docs/specs/reaper-removal-out-of-process.eli16.md. Test file: tests/unit/agent-worktree-reaper-out-of-process.test.ts, tests/unit/agent-worktree-reclaim-runner.test.ts.

- **Harm removed.** The cleaner for finished work copies looked through all of them every hour, and once more a quarter of an hour after every start of the server. On a computer with about 220 copies one pass took 80 to 95 seconds of processor time, seen on 29 December 2026, and removed nothing. When the server started twice close together, two passes ran 15 minutes apart.
- **Smallest change.** The timers stay, but they start a pass only when the last complete one, as it stands on disk, is 24 hours old. Whether it was complete is read from the record of the run and its own report.
- **Left out on purpose.** What the cleaner removes and keeps, its limit of 20 removals in one pass, its records, a pass that is asked for directly, and the practice pass of an agent whose cleaner may not remove anything yet: that one still looks every hour.
- **Over-block and under-block.** A finished work copy can stand up to a day longer than before.
- **Failure.** If the record or the report is missing or cannot be read, a pass is due. If reading fails with an error, that is written to the log and the pass runs.
- **Does the server wait?** Nobody waits. Two small files are read once an hour.
- **Layer and authority.** No new authority. The cleaner may remove exactly what it could remove before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer counts for itself, from the files on its own disk.
- **External surfaces.** None. No page and no message changes.
- **Rollback.** Revert the commit. No record has a new form.
- LIVE: on with the installation

### Seen before

- **Searched:** the cleaner, the program that starts its background run, the record of the run, the marks that tell the disk watch whether the cleaner is alive, the list of guards, and the settings.
- **Found:** the record of a run says "finished" also for a run that was stopped by force. So the report of the same run is read too: it must be the last one of that run, with a readable list and no early stop.
- **Found:** the disk watch calls the cleaner stopped only after two days, and the list of guards expects one pass a day. Neither relied on the hourly rhythm.
- **Used again:** both files exist already. No new record and no new setting.
- **Limit:** a pass that always runs out of time is never complete and comes back every hour, as before.
- **Limit:** the long design paper of November still tells of one pass an hour. Its plain overview now says what holds.

### Constitution check

One completed run on the record on 29 December 2026 at 16:54 Pacific, 113 standards, 3 possible points, answered here:

- **A pass that always runs out of time comes back every hour (No Unbounded Loops):** the point is right that such a pass is not slowed further. It is no new loop: until now every pass came back every hour, also after a complete one. The brakes stay: one pass at a time, an end by force after 15 minutes, 20 removals, and a path that failed three times is left out. A longer pause after a stopped pass would leave finished copies on a filling disk, which is the harm this cleaner exists for. Two days after the installation the last report of two computers is read for an early stop.
- **The proof in the shipped program (Bug-Fix Evidence Bar):** the fault was measured in the running program: a pass every hour and two passes 15 minutes apart after two starts. One case drives the real timers of the cleaner through several starts of the server and fails without the change; the red and the green run are listed in this record. Whether the installed program makes one pass a day can only be read after the installation, and the record says so as something still to be looked at.
- **Fixed numbers (Judgment Within Floors):** only the 24 hours are new. They come from the measurement: 80 to 95 seconds of processor time for a pass that mostly finds nothing. A day is also what the list of guards already expects, and half of the time after which the disk watch calls the cleaner stopped. The case that needs more is not refused: a pass that reached its limit goes on at the next hour. The limit of 20 removals and the three failures are older and unchanged.

### Framework generality

No framework difference. The cleaner runs without a model.

## Member: A letter gets one more try shortly before the server gives it up

- **Harm:** when the session a letter is meant for does not run, the server tries again for five minutes and then gives the letter up. The pauses between the tries double: about 15, 45, 105 and 225 seconds after the start. The next try would come after the five minutes are over. A session that came back in the last minutes was therefore never tried again, and its letter was given up while it was running.
- **Smallest change:** one more try is made 30 seconds before the five minutes end, unless there was already one in the half minute before that moment. It is made before the end and not after it, because nothing is typed any more once the five minutes are over.
- **Left out on purpose:** The five minutes stay as they are, and so do the pauses before the last try, the words of the notice to the sender, and the rule that decides which session may get the letter. A letter to a session that stays away is given up as before.

### Summary of the change

The pauses between the tries double, so the next one could fall behind the five minutes after which a letter is given up. A session that came back in between never got it. One try is now due 30 seconds before the end, while a letter may still be typed. Tier 1.

### Decision-point inventory

`is a last try due` — invariant; basis: enumerable-domain; evidence: the time of the first try, the time of the last one and the present time decide it; there is no other input.

### A session that comes back in the last minute

A letter waits for a conversation that has ended. After four minutes the conversation runs again. Half a minute before the end the letter is tried once more, is typed once and is not given up. If the conversation stays away, there is that one try more, then one notice to the sender.

### 1. Over-block

None. Nothing is refused or held back.

### 2. Under-block

A session that comes back after the last try, less than a minute before the end, still misses the letter; its sender is told, as today. The same holds when the server itself stands still over the last half minute.

### 3. Level-of-abstraction fit

The function that decides between waiting, trying and giving up gets one more moment at which a try is due. Whether the letter may be typed is still decided where it was.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The try is counted and stored before it is made, like every other one, so it is not repeated, also not after a restart of the server. A letter whose typing has begun, or that waits for a free place, does not reach this decision. The limit of ten tries stands before it.

### 6. External surfaces

None to people. An agent can get a letter that was given up before.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; an agent gets a letter that was given up before

### 7. Multi-machine posture

Machine-local by design: machine-local-justification: hardware-bound-resource. The session a letter is typed into runs on this machine; letters to other machines have their own way.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-29, on the whole text without the numbers of the test runs: 3 findings. None changed the code.

- Judgment Within Floors, the 30 seconds before the end and the half minute behind an earlier try: both are the present shortest pause between two tries, taken over and not newly chosen. The server looks every 15 seconds, so 30 seconds leave it two looks before nothing is typed any more. A session that comes back later than that misses the letter, and its sender is told, as today. Trying at the moment a session comes back would be a second mechanism; one seen case does not carry it.
- Judgment Within Floors, the five minutes: unchanged and outside this change. The sender is told at their end and can write again.
- Judgment Within Floors, the ten tries: unchanged. With the doubling pauses five tries are the most that fit into the five minutes, so this limit is not reached here.

### Conclusion

A session that comes back in time gets the letter that waited for it.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each letter gets at most one try more, inside the same five minutes and under the same limit of ten tries. No registered class names this fault.

### Evidence pointers

tests/integration/message-starts-closed-conversation.test.ts.

### Seen before

- **Searched:** every place that decides when a waiting letter is tried again or given up, and the place that types it.
- **Found:** one function decides on the tries; the place that types refuses once the five minutes are over.
- **Differs:** no second way to deliver; the existing one gets one more moment to try.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code on 2026-12-29 by a session that did not write it, after one round. It asked for one sentence in the paper: the last try comes before the end of the five minutes and not after it, because nothing is typed after the end. The sentence stands there. No line of the program changed after the reading. It ran nothing itself.

Tier 1. Runtime files: src/messaging/DeliveryRetryManager.ts. Test file: tests/integration/message-starts-closed-conversation.test.ts.

- **Harm removed.** When the session a letter is meant for does not run, the server tries again for five minutes and then gives the letter up. The pauses between the tries double: about 15, 45, 105 and 225 seconds after the start. The next try would come after the five minutes are over. A session that came back in the last minutes was therefore never tried again, and its letter was given up while it was running.
- **Smallest change.** One more try is made 30 seconds before the five minutes end, unless there was already one in the half minute before that moment. It is made before the end and not after it, because nothing is typed any more once the five minutes are over.
- **Left out on purpose.** The five minutes stay as they are, and so do the pauses before the last try, the words of the notice to the sender, and the rule that decides which session may get the letter. A letter to a session that stays away is given up as before.
- **In both cases.** A letter waits for a conversation that has ended. After four minutes the conversation runs again. Half a minute before the end the letter is tried once more, is typed once and is not given up. If the conversation stays away, there is that one try more, then one notice to the sender.
- **Over-block.** None. Nothing is refused or held back.
- **Under-block.** A session that comes back after the last try, less than a minute before the end, still misses the letter; its sender is told, as today. The same holds when the server itself stands still over the last half minute.
- **Layer and authority.** The function that decides between waiting, trying and giving up gets one more moment at which a try is due. Whether the letter may be typed is still decided where it was. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The try is counted and stored before it is made, like every other one, so it is not repeated, also not after a restart of the server. A letter whose typing has begun, or that waits for a free place, does not reach this decision. The limit of ten tries stands before it.
- **Multi-machine posture.** Machine-local by design: machine-local-justification: hardware-bound-resource. The session a letter is typed into runs on this machine; letters to other machines have their own way.
- **External surfaces.** None to people. An agent can get a letter that was given up before.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-29, on the whole text without the numbers of the test runs: 3 findings. None changed the code.

- Judgment Within Floors, the 30 seconds before the end and the half minute behind an earlier try: both are the present shortest pause between two tries, taken over and not newly chosen. The server looks every 15 seconds, so 30 seconds leave it two looks before nothing is typed any more. A session that comes back later than that misses the letter, and its sender is told, as today. Trying at the moment a session comes back would be a second mechanism; one seen case does not carry it.
- Judgment Within Floors, the five minutes: unchanged and outside this change. The sender is told at their end and can write again.
- Judgment Within Floors, the ten tries: unchanged. With the doubling pauses five tries are the most that fit into the five minutes, so this limit is not reached here.

### Seen before

- **Searched:** every place that decides when a waiting letter is tried again or given up, and the place that types it.
- **Found:** one function decides on the tries; the place that types refuses once the five minutes are over.
- **Differs:** no second way to deliver; the existing one gets one more moment to try.
