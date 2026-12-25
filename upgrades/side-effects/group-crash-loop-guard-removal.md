# Side-Effects Review — Group: Crash-loop guard removal

**Version / slug:** `group-crash-loop-guard-removal`

**Change class:** correction — corrects: observed: a guard shown as switched on failed all 37 of its recorded passes on December 23 and 24 and never paused a job — surface: the list of safety checks no longer shows a job guard that does nothing, and its hourly error line in the server log is gone

## Summary of the change

Harm. The crash-loop guard for scheduled jobs shows as on but switches nothing off. All 37 entries in its evidence log on the Studio, from 01:11 Pacific on December 23 to 07:56 on December 24, are failed passes, and on December 24 three passes froze the server for about 1.2 seconds each. Repairing only its file format would do damage: in the 14 days to December 23 its rule of three failures in 24 hours would have hit 10 of 104 jobs, and 9 of those 10 went on to succeed by themselves.
Smallest change. Remove the guard, its start in the server, its setting, its rows in the two registers and its two test files. Nothing is added.
Left out. No new rule replaces it. The scheduler already raises an alert after two failures in a row for a critical or high-priority job and three for others. Nothing switches a failing job off by itself, and on a jobs file of this format nothing did before.

## Composition

One removal. Deleted: src/monitoring/CrashLoopPauser.ts and its two test files. Shortened: src/commands/server.ts, src/core/types.ts, src/monitoring/guardManifest.ts, src/data/feature-ladders.json, a comment in src/monitoring/ResumeQueueDrainer.ts, two documentation pages and CLAUDE.md. The overview is in upgrades/side-effects/crash-loop-guard-removal.eli16.md.

## Decision-point inventory

One decision point is removed: whether to switch a job off after repeated failures. None is added.

## 1. Over-block

None. Nothing is blocked any more by this code.

## 1b. Simplest robust route

Remove the guard. Keep.
Repair the file format and keep the rule. Cut, because the rule hits jobs that recover.
Write a better rule. Cut. Of the 10 jobs only the nightly transcript archive did not recover in the 14 days, and its repair is already under way. Switching it off would have hidden the fault.

## 2. Under-block

A job that fails forever keeps running on its schedule. That was already so on any agent whose jobs file is a plain list, and wherever the guard only logged, which is its default. An agent that armed the guard AND has a jobs file with a `jobs` list inside loses a working switch-off. No such agent is known; other people's installations were not checked.

## 3. Level-of-abstraction fit

Failures in a row are counted by the scheduler, which owns the runs. That stays the only place.

## 4. Signal and authority

Under docs/signal-vs-authority.md this removes a simple counter that had authority to switch jobs off. The remaining alert is a signal.

## 4b. Judgment-point check

Whether a failing job should be switched off is a judgment. It moves from a fixed count to whoever reads the alert.

## 5. Interactions

The guard list and the maturation list each lose one row. The resume queue still refuses to start a job that is switched off, for whatever reason. The word "crash loop" elsewhere means server restarts and is not touched. A file crash-loop-pauses.jsonl, if one exists, is left alone; nothing reads it.

## 6. External surfaces

The dashboard's list of safety checks shows one row fewer. Two documentation pages no longer describe the guard. The website page exo3 still lists a crash-loop pauser among the strengths. Changing it needs screenshots of the page, so it is a separate small change. The server log loses one start line and the hourly error line.

## 7. Multi-machine posture

Machine-local BY DESIGN. Each machine ran its own guard, and each stops with its own update.

## 8. Rollback cost

Revert this patch and install normally. No stored data changes. An old setting would then apply again.

## Installed agents

The start of the guard is in the server program itself, so an update removes it with the class. No hook, script, skill, default setting or agent briefing names it, so no migration is needed. A leftover setting is ignored.

## Conclusion

Tier 1. A removal of about 700 lines, reversible with one revert.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change removes an action the server could take on its own and adds none.

## Evidence pointers

Studio: logs/feature-evidence.jsonl holds 37 rows for monitoring.crashLoopPauser, all "pause pass failed", from December 23 09:11 to December 24 15:56 UTC. The server log of December 24 names runCrashLoopPass as the longest part of three freezes (14:28, 16:56, 17:32 UTC). The 14-day count reads .instar/ledger/job-runs.jsonl for the 104 enabled jobs with runs, without canary runs and critical jobs.

## Tests that go

The Chief of Staff approved both files by name on December 23 (03d192e3): tests/unit/crash-loop-pauser.test.ts with 8 tests and tests/e2e/crash-loop-pauser-wired-at-boot.test.ts with 9. Each of the 17 builds the removed class or checks that the server starts it. Two other files keep their other tests and lose only the guard's name.

## Seen before

- **Searched:** CrashLoopPauser and crashLoopPauser in the source, scripts, dashboard, website, tests, skills and documents on 003fec91 and again on e995ffb3, and in the messages of December 23.
- **Found:** Maturation reported the format fault (92df6a4e) and the unsuitable rule.
- **Differs:** earlier work added the guard's start at boot. This removes it.
- **Left as history:** a rule text in docs/STANDARDS-REGISTRY.md and an example in skills/spec-converge/SKILL.md still name the class, and so do several older specs.

## Second-pass review

**Reviewer:** Maturation (echo-maturation-machinemaintenance-fleet)

PASS on the whole patch and this record, no harm found (a48d9868). Exactly one row leaves each register, and nothing of Maturation's reads the ladder row. Section 2 is a fair account of what is lost. The scheduler's alert exists, and the other parts the removed block used are still used in server.ts. On the reviewer's note the website sentence now names critical jobs as well. The reviewer ran no tests and no type check. After the review the edit to the exo3 page was taken out again.

**Second reader, on the new base e995ffb3:** Ladder Operations (echo-ladder-operations)

PASS on code and papers (6e45a23f). The removed block leaves nothing unused behind in server.ts, exactly one row leaves each register, and no source, script, dashboard page or test names the guard any more. No type check by the reader.
