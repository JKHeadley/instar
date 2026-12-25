# Side-Effects Review — Group: two needless stops less

**Version / slug:** `group-two-needless-stops-less`

**Change class:** correction — corrects: observed: on 25 December 2026 the next change waited more than a minute for the test computer at 00:12:34 (#5151) and 06:23:54 (#5186), and between 01:00 and 06:20 the server stood still 20 times for 1 to 2 seconds — surface: the wait between two test runs, and the server answers without a short stop every two minutes

1. **Harm, one per member:** (1) Before a change is tested, the line reads the newest version of main. If a landing moves main during that read, the answer is not used, rightly, but the next try waited a whole minute and up to 30 seconds more: nine times since 17 December, twice in 33 runs on 25 December. (2) Every two minutes one check read all running sessions in one go, with several blocking calls each. With many sessions the whole server stood still for one to two seconds: 20 times between 01:00 and 06:20 on 25 December.
2. **Smallest change:** (1) If the answer was good and only overtaken by a landing, the line looks again after 5 seconds, by a timer of its own. (2) The check lets waiting work run before it reads each session.
3. **Left out:** (1) a missing answer and one that came too late: there the minute stays; whether an answer may be used is decided as before; (2) the calls themselves, which stay blocking, and what the check reads and when it reports.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A missing or late answer still waits the full minute | group-two-needless-stops-less.md | upgrades/side-effects/two-needless-stops-less.eli16.md |
| The same sessions are read and the same limits decide | group-two-needless-stops-less.md | upgrades/side-effects/two-needless-stops-less.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each takes away a stop that nobody needed, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** no change is tested on an old base; the second read must succeed like the first. The same sessions are checked with the same limits.
3. **Level of abstraction:** each repair stands where the time was lost: at the wait after an unused read, and in the loop over the sessions.
4. **Signal vs authority:** no member gains authority. The check for stuck sessions only reports. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file.
6. **External surfaces:** at most one more read of main after 5 seconds, and only after a landing.
7. **Multi-machine posture:** machine-local by design, as in the members' records: only the coordinating machine starts changes, and each machine reads its own sessions.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Framework generality

Neither member branches on the program a session runs; sessions of claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: one timer per overtaken read, which looks at the queue once after 5 seconds; it needs a new movement of main to come again. No job is added.

## Tests

- Overtaken read: with the old code exactly the one planned case of 1132 fails, and three further controls (no timer, a silent GitHub, a late answer) each fail in exactly their planned case; with the change all 4244 cases of its run pass, none skipped.
- Check for stuck sessions: without the change 16 of 17 cases of the test file pass and exactly the planned one fails; with it all cases of the 128 named files that run pass, 3 speech cases are skipped because their model is not on the test computer.

## 6b. Operator-surface quality

Less waiting between two test runs, and a server that answers without a short stop. No new text or button.

## 6c. Delight the user

With many sessions open, the server answers at once instead of standing still every two minutes.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One look per read that a landing overtook, at most one read every 5 seconds for a change, and only as long as main keeps moving.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place that lost the time.

## Constitution check

Checked once for each change on 25 December 2026, 112 standards each, both runs completed; each named one point, and both are answered in the member's record. For the second one the proof on a running server can come only after the installation: the short stops are counted again in the first full hour.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The next test run no longer waits a minute when a landing got in between

### What this change holds

Harm. Before a change starts, the line reads which version of main it will be tested with. If a landing moves main during that read, the answer is thrown away, rightly, and the next try waits 60 seconds plus up to 30 until the queue is looked at again. Seen nine times since 17 December, twice in 33 runs on 25 December; the second time the gap was 1:36 instead of about 25 seconds.
Smallest change. If GitHub gave a good answer and only a landing overtook it, the line looks again after 5 seconds, by a timer of its own.
Left out. When GitHub does not answer, or answers too late, the minute stays.

### Decision points

One is changed: how long to wait after a base read that was not used. It depends only on whether GitHub gave a usable answer. Whether the answer may be used is decided as before.

### Over-block and under-block

Nothing that waited rightly starts sooner: a missing answer and a late one keep the 60 seconds, also when main moves at the same time. No change starts with an old base; the second read must succeed like the first.

### Failure modes

If main moves again during the second read, the line waits 5 seconds again; each round needs a new landing, or a new base that somebody else entered for the same change, so it ends by itself. If the timer is lost in a restart, the normal look at the queue every 30 seconds takes over, as today. If the entry has gone meanwhile, the timer only looks at the queue once.

### Self-action

One timer per overtaken read: it looks at the queue once after 5 seconds and does nothing else. It cannot repeat without a new movement of main or of the base of the change, and it is not kept over a restart.

### Class-Closure Declaration

`unbounded-self-action`: n/a. One look per read that a landing overtook, at most one read every 5 seconds for a change, and only as long as main or the base of the change keeps moving.

### Signal vs authority

Unchanged. The change adds no check and no permission.

### Multi-machine posture

machine-local BY DESIGN: only the coordinator starts changes, and the wait belongs to its own queue entry. An update replaces the whole installed package.

### Team posture

There is no new permission.

### Rollback cost

Reinstall the previous version. Nothing is stored.

### Seen before

- **Searched:** the open pull requests for this file and this message, the history of the function, and the lists of the other sessions.
- **Found:** the minute came with the first version of this check and was meant for reads that fail. No open pull request touches this file. Two sessions named the harm in the same minute; Studio Turns gave it to one owner.
- **Differs:** only the overtaken read waits less.

### Constitutional review

One run, 112 standards, one possible finding; no change needed.

- **Capacity Safety — No Unbounded Self-Action:** the quick look cannot feed itself. A read does not move main; each further quick look needs a landing, or a new base for the same change, during the read itself. Main moves only when a change lands or a release is written, minutes apart. Even if it moved all the time, there is at most one read every 5 seconds for a change, and a GitHub that does not answer or answers late stops it at once: then the full minute applies. As soon as one read succeeds, the change starts and the wait is over.

### Second-pass review

**simplestRobustRoute** Outcome: the next change starts seconds after a landing. Failure prevented: a lost minute of the test computer when main moves during the read. The other route, using the overtaken answer, would test with an old base. Leaving the timer out would keep up to 30 seconds of the harm. Cost: at most one more read after 5 seconds. Guard: one case for the 5 seconds with its own timer, three for the minute that stays.

**Reviewer:** Ladder Operations, who did not write this change, read it in full on 25 December 2026: the 5 seconds need both a landing during the read and a valid answer; the wake-up also plans the send to another machine, the path that lost the minute; every further quick look needs a further landing. Verdict: pass.

## Member: The check for stuck sessions no longer freezes the server

Tier 1. Files: src/monitoring/StaleSessionBackstop.ts, tests/unit/stale-session-backstop.test.ts, upgrades/next/stuck-check-lets-others-run.md (release note).

- **Harm removed.** 20 freezes, 28 seconds, in five hours and twenty minutes; in the last full hour 9 of 18 freezes.
- **Smallest change.** One line: let waiting work run before each session is read.
- **Left out on purpose.** The calls themselves stay blocking, and the check still reads one value per session that only jobs need. Both would save a little more time, but the freeze is gone without them. No new setting.

### Review

- **Over-block and under-block.** Nothing is blocked. The same sessions are read and the same limits decide about a report.
- **A session ends during the round.** Its reading is empty, as today when a session ends between the first look and the reading. The next round drops it.
- **Two rounds at once.** A round of 29 sessions takes about two seconds and the next starts after two minutes.
- **The time of the round.** Each stretch is now one session, some 10 to 60 milliseconds.
- **Layer and authority.** See docs/signal-vs-authority.md. The check only reports; it never ends a session. Unchanged.
- **Interactions.** The recovery step is asked after the reading of its session, as before.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: each machine reads its own terminal sessions.
- **Migration.** None.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the uses of setImmediate in src/core and src/monitoring, and open pull requests about this check.
- **Found:** the same pause in other long loops, for example in CodexDeliveryObserver.ts and DeletionIntentLog.ts.
- **Differs:** this check had none. No open pull request touches it.

### Constitution check

One run on the full text, 112 standards, one finding.

- **Live-User-Channel Proof Before Done.** Right: the proof on the running server is still missing. It can come only after the installation. In the first full hour after it, freezes with about 100 blocking calls on the two-minute beat are counted again; the expected number is zero. Until then this change counts as landed, not as proven.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
