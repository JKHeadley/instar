# Side-Effects Review — Group: the job switch works, and jobs survive a failed migration

**Version / slug:** `group-job-switch-works-and-jobs-survive-a-failed-migration`

**Change class:** correction — corrects: observed: two agents reported on 2026-12-10 and 2026-12-15 that switching a built-in job answers with success words or an error and leaves the job as it was; and on 2026-11-21 the automatic job migration of an update failed its check and its rollback deleted the whole schedule folder, so 17 custom jobs of one agent stopped for hours — surface: the On and Off switch on the Schedule page, and the rollback of the job migration after a failed check

1. **Harm, one per member:** (1) The switch for a scheduled job writes only to jobs.json, although a job's own file wins over it; for a job with a file of its own, 93 of them on one machine on 24 December 2026, switching changes nothing. Two agents reported it on 10 and 15 December. (2) When the check after the automatic job migration fails, the rollback deletes the folder with all schedules, those of earlier jobs included: on 21 November 17 custom jobs of one agent stopped for hours.
2. **Smallest change:** the switch writes to the job's own file when it has one, otherwise to jobs.json as before; the job files are read before a migration, and after a failed check exactly those are put back and only added files are removed.
3. **Left out:** refreshing the running scheduler at once from the two separate addresses; the operator's own rollback command, a second attempt at the migration, and a separate alert. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The switch writes to the file that wins | group-job-switch-works-and-jobs-survive-a-failed-migration.md | upgrades/side-effects/job-switch-works-and-jobs-survive-a-failed-migration.eli16.md |
| Exactly the earlier job files are put back | group-job-switch-works-and-jobs-survive-a-failed-migration.md | upgrades/side-effects/job-switch-works-and-jobs-survive-a-failed-migration.eli16.md |

The two members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one test run serves both. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** both concern the small file each job has. One changes its on or off setting when somebody uses the switch; the other puts such files back when an update could not finish moving them. A setting switched before an update is part of what is put back.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** the enable address now refuses a job that has no file of its own, as the disable address already does; before, it answered "ok" and did nothing. If a job file cannot be read before the migration, the migration does not start and the update names the error.
2. **Under-block:** a job copied from another machine runs only with its approved checksum, so switching it needs a new approval; the disable address already behaved that way. A server stopped between the migration and its check stays migrated, as before.
3. **Level of abstraction:** the new function sits beside the two helpers that write the same field; the migration's check is unchanged, only what follows a failed one.
4. **Signal vs authority:** no new authority. The same callers may switch the same jobs. See docs/signal-vs-authority.md.
5. **Interactions:** switching off also records the checksum of the job's text, as the disable address already did. An update keeps the setting.
6. **External surfaces:** `PATCH /jobs/:slug` works for jobs with a file of their own; `POST /jobs/:slug/enable` can answer 404. The marker of an automatic rollback names it as automatic.
7. **Multi-machine posture:** a job's file belongs to the machine it is on, before and after this change.
8. **Rollback cost:** revert the commit, or one member's files. Jobs keep the state they were last switched to.

## Framework generality

Framework-agnostic: both members write job files on disk and have no branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no loop, timer or retry. The migration is still tried once.

## 6b. Operator-surface quality

No page or button changes; the existing switch now has an effect.

## 6c. Delight the user

A switch does what it says, and an update that cannot finish leaves the jobs running.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** the specification of the job files already asks that an agent goes on with its jobs after a failed check; two reports name the switch.
- **Differs:** no earlier change repaired the dashboard switch or separated the automatic rollback from the operator's.

## Constitution check

Checked once for each change on 24 December 2026, both runs completed. Switch: three points, answered in the record; named as open is that a job copied from another machine loses its approval when it is switched, as it already does at the disable address; it is tracked and looked at next on 28 December. Migration: five points, one accepted (the wording of the evidence), four answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: The job switch reaches the job's own file

### Summary of the change

Harm. The switch for a scheduled job writes only to jobs.json, although a job's own file wins over it. For a job that has a file of its own, switching changes nothing and answers "Updated on disk, but the live scheduler still reports" the old state. On the Studio that is 93 jobs on December 24. Two agents reported it on December 10 and 15.
Smallest change. The switch writes to the job's own file when it has one, with the two helpers that already exist for that file, and otherwise to jobs.json as before. The enable address answers 404 instead of "ok" for a job without a file of its own, as the disable address already does.
Left out. The separate enable and disable addresses still do not refresh the running scheduler at once; it reads the files again when the next job starts.

### Decision-point inventory

None new.

### 1. Over-block

The enable address now refuses a job that has no file of its own. Before, it answered "ok" and did nothing.

### 1b. Simplest robust route

Write to the file that wins. Keep.
Write to both places. Cut: the entry in jobs.json has no effect while the job's own file exists.

### 2. Under-block

A job file that cannot be read as JSON is not changed. The switch then still answers with an error, because it compares the running scheduler with the wish.

A job copied from another machine runs only while its file has the approved checksum. Switching it changes the file, so the job is refused until the file is approved again. The disable address already does that today; now the dashboard switch does too. A repair of that would be a change of its own.

### 3. Level-of-abstraction fit

The new function sits beside the two helpers that write the same field in the same file.

### Framework generality

The change is framework-agnostic: it writes a job's setting and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No new authority. The same callers may switch the same jobs. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Switching off records the job text's checksum, so the dashboard can say later that the text changed. That already happened on the disable address and now also happens on the dashboard switch. A script job has no text file; only its on or off setting changes. An update keeps the setting, because it lives in the job's own file.

### 6. External surfaces

PATCH /jobs/:slug works for jobs with a file of their own. POST /jobs/:slug/enable can answer 404. No page text changes.

### 7. Multi-machine posture

Machine-local BY DESIGN. A job's file belongs to the machine it is on, as before.

### 8. Rollback cost

Revert the commit. Jobs keep the state they were last switched to.

### Installed agents

The change is in the server program. No hook, script, skill, default setting or agent briefing changes, so no migration is needed.

### Conclusion

Tier 1. About twenty lines, reversible with one revert.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/integration/scheduler-live-state-lifecycle.test.ts switches three jobs off and on: one that is also in jobs.json, one with a text file and one script job. tests/e2e/console-home-lifecycle.test.ts does the same through the real server for a job on the Schedule page.

### Seen before

- **Searched:** the users of both helpers, the tests of both addresses, the open bug reports about jobs.
- **Found:** reports 3bb282da and 4f0e009b. The agent briefing tells agents to edit the job's own file by hand.
- **Differs:** nothing earlier repaired the dashboard switch.

### Constitution check

One run on this record on December 24, completed, three possible violations. Nothing was changed in the code.

- **Always a multi-machine entity.** Named because the setting stays on one machine. That is not new: a job file belongs to its machine, and a switch must be able to stop a job on one machine only. This change does not touch it.
- **No deferrals.** Right about the copied job that loses its approval when it is switched. It is tracked as the project copied-job-switch-keeps-approval, with its next look on December 28. The disable address already did it before.
- **No manual work.** The agent briefing still tells agents to edit a job's own file. That is still correct and does the same as the switch.

### Second-pass review

**Reviewer:** Ladder Operations (echo-ladder-operations), who did not write the change

**Verdict:** PASS on the code, by reading (44eabea5). A job in both places: the file is written and jobs.json stays alone, which is right because the file wins. A script job: only its on or off setting changes, and a test covers it. The reviewer's one note, about jobs copied with an approval, is in section 2. No type check by the reviewer.

## Member: A failed job migration keeps the jobs that were there

Tier 1. Runtime files: src/commands/jobMigrate.ts, src/core/PostUpdateMigrator.ts, and one comment in src/scheduler/MigrationInvariants.ts. Test file: tests/unit/PostUpdateMigrator-autoMigrate.test.ts.

- **Harm removed.** When the check after the automatic job migration fails, the rollback deletes the folders with all schedules, including those of jobs that were there before, and notes that the operator chose it. On 21 November 2026 the 17 custom jobs of one agent stopped for hours. Shown again on 24 December 2026 by a test.
- **Smallest change.** The job files are read before the migration. After a failed check exactly those files are put back, and only files the migration added are removed.
- **Left out on purpose.** The operator's own rollback command, which still removes the schedule folder; a new attempt at the migration; a separate alert when the number of jobs drops, because the update result already names the failed check; and the choice between short and full job instructions that an earlier migration carried over, which the rollback may still take back, so such a job would run with the default instructions (never seen).
- **Over-block.** If a job file cannot be read before the migration, the migration does not start and the update names the error. Nothing has been written at that point.
- **Under-block.** A server that is stopped between the migration and its check stays in the migrated state, as before; the next update checks again.
- **Layer and authority.** The check itself is unchanged; only what follows a failed one. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local by design: each machine migrates and rolls back its own job files, as before. Nothing is sent to another machine.
- **External surfaces.** The marker file names an automatic rollback as its reason, and the line of the next update says "explicitly abandoned or rolled back earlier".
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the migration files, open changes about migration and rollback, and the specification of the job files.
- **Found:** the specification already asks that after a failed check the agent goes on with the jobs it had. The code called the operator's rollback instead, which deletes the folder.
- **Differs:** no earlier change separates the automatic rollback from the operator's.

### Constitution check

One run on this record, completed, five possible findings.

- **Nothing that mattered is silently lost, job settings.** Right, and unchanged by this repair: the function that takes back carried job settings may also take back those of an earlier successful run. It concerns only the choice between short and full instructions, was never seen, and the job itself keeps running. It is named here so that it is not forgotten.
- **Rule 57, no automatic second attempt.** Unchanged on purpose. The marker already keeps later updates from trying again, and a person can start the migration by hand at any time.
- **Rule 60, files kept in memory.** An agent has a few dozen job files of a few kilobytes each, and the migration already reads all of them. A limit would protect against a case that does not exist.
- **Rule 32, each machine for itself.** The job files of this form lie on each machine, before and after this change. Sharing them is a subject of its own.
- **Rule 70, evidence.** Accepted for the wording: the record now says that the test proves the files and does not start a scheduler. On 21 November the jobs stopped because these files were gone.

### Framework generality

The change is framework-agnostic: it concerns job files on disk and has no branch on claude-code, codex-cli or gemini-cli.

- **Harm:** when the check after the automatic job migration fails, the rollback deletes the folders with all schedules, including those of jobs that were there before, and notes that the operator chose it. On 21 November 2026 the 17 custom jobs of one agent stopped for hours. Shown again on 24 December 2026 by a test.
- **Smallest change:** the job files are read before the migration. After a failed check exactly those files are put back, and only files the migration added are removed.
- **Left out on purpose:** the operator's own rollback command, which still removes the schedule folder; a new attempt at the migration; a separate alert when the number of jobs drops, because the update result already names the failed check; and the choice between short and full job instructions that an earlier migration carried over, which the rollback may still take back, so such a job would run with the default instructions (never seen).

### Summary of the change

The automatic rollback gets its own small function that restores the job files as they were. Tier 1, two runtime files, about forty lines, and one corrected comment.

### Decision-point inventory

None new. The check that decides whether the migration was right is unchanged.

### 1. Over-block

A job file that cannot be read stops the migration before it writes anything.

### 2. Under-block

A server that is stopped between the migration and its check stays in the migrated state, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the automatic rollback used a command made for an operator who wants the old form back. The two have different purposes, so they are separated. The files are few and small, and the check follows at once in the same step, so they are kept in memory and not in another folder.

### Framework generality

The change is framework-agnostic: it concerns job files on disk and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority is added. The rollback removes less than before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

As before, the marker keeps later updates from trying the migration again. Job settings that the migration carried into the configuration are taken back by the same function as before. If an earlier, successful run had carried some too, they are also taken back, as before.

### 6. External surfaces

The reason in the marker file and one line in the result of the next update.

### 7. Multi-machine posture

Machine-local by design: each machine migrates and rolls back its own job files, as before. Nothing is sent to another machine.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

After a failed check the agent has the job files it had before, byte for byte, as the specification asks. The scheduler reads those files as always; the new test proves the files, it does not start a scheduler.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/unit/PostUpdateMigrator-autoMigrate.test.ts, and docs/specs/INSTAR-JOBS-AS-AGENTMD-SPEC.md, invariant 9.

### Seen before

- **Searched:** the history of the migration files, open changes about migration and rollback, and the specification of the job files.
- **Found:** the specification already asks that after a failed check the agent goes on with the jobs it had. The code called the operator's rollback instead, which deletes the folder.
- **Differs:** no earlier change separates the automatic rollback from the operator's.

### Constitution check

One run on this record, completed, five possible findings.

- **Nothing that mattered is silently lost, job settings.** Right, and unchanged by this repair: the function that takes back carried job settings may also take back those of an earlier successful run. It concerns only the choice between short and full instructions, was never seen, and the job itself keeps running. It is named here so that it is not forgotten.
- **Rule 57, no automatic second attempt.** Unchanged on purpose. The marker already keeps later updates from trying again, and a person can start the migration by hand at any time.
- **Rule 60, files kept in memory.** An agent has a few dozen job files of a few kilobytes each, and the migration already reads all of them. A limit would protect against a case that does not exist.
- **Rule 32, each machine for itself.** The job files of this form lie on each machine, before and after this change. Sharing them is a subject of its own.
- **Rule 70, evidence.** Accepted for the wording: the record now says that the test proves the files and does not start a scheduler. On 21 November the jobs stopped because these files were gone.

### Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change

**Verdict:** PASS on the code, on 24 December 2026 at 10:54 Pacific. It did not run types or tests.

1. The migration writes jobs only into the two folders that are saved before; the third is only read, so leaving it alone is right.
2. A schedule folder that is left empty is harmless: the program then uses the old list, as before. The readers of the marker only look whether the file exists, not at its reason. The operator's own rollback is unchanged.
3. It confirmed the open point about carried job instructions: possible, never seen, no code for it, one sentence under what is left out. It is there.
