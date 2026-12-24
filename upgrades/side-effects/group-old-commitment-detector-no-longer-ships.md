# Side-Effects Review — The old commitment detector no longer ships

**Version / slug:** `group-old-commitment-detector-no-longer-ships`

**Change class:** correction — corrects: observed: 2,634 of the 2,762 action items on one agent came from one shipped job, and 8 of them had been marked done in five weeks — surface: which jobs an agent gets, and keeps at an update

## Three questions

1. **Harm removed, and how often:** the shipped job commitment-detection, on by default every five minutes, wrote 2,634 of the 2,762 action items on one agent (95 percent, written from 20 November to 8 December 2026). By 23 December 8 of them had been marked done; the rest is being cleared by hand since the 24th. One pass was a whole model session: 7 model calls and 46 seconds (median of 264 of the 333 runs from 1 to 8 December 2026). Every five minutes that is 288 sessions a day.
2. **Smallest change:** the job goes from the two places that ship it. The installer takes our unchanged text out of the two places an update leaves behind, because one of them would switch it on again.
3. **Left out on purpose:** the action items already stored, the overdue reader, the commitment tracker and its own scanner in the server, and any copy whose instructions somebody changed.

## What is known and what is inferred

- Known: the reader keeps a switched-off schedule file in front of an old entry in jobs.json. But the update turns every jobs.json entry whose name is not shipped into a job of the user, switched on. A rehearsal of the three update steps showed it: on the old code the job ran again after an update although its schedule file said off.
- Known: on one real agent all three copies (schedule, jobs.json, user folder) carry one of our shipped texts and are recognised. Its interval had been changed in two of them.
- Known: seven different texts were ever shipped (setup since 23 March, template since 13 May 2026, read from the history of both files). The agent's port is the only part that may differ.
- Known: where an agent keeps a changed copy only in jobs.json and has confirmed or given up the conversion of old jobs, that copy stays hidden behind the switched-off schedule file. It did not run before either.
- Known, a choice: a copy with CHANGED instructions that is on in jobs.json runs after an update even if only its schedule file said off. The old code does the same (rehearsed on both).
- Known: two older specifications (job cost reduction, job model routing) still plan a conversion of this job. They stay as history.
- Not known: how many items the job wrote on agents of others.

## What changes

- `src/commands/init.ts`, `src/scaffold/templates/jobs/instar/commitment-detection.md`: the job is gone, with the pair tag in `evolution-overdue-check`.
- `src/scheduler/InstallBuiltinJobs.ts`: knows the seven shipped texts by their checksum. It removes a matching entry from jobs.json and switches off a schedule whose user file holds one of them. A user job of the same name with other instructions is left alone.
- `src/scheduler/JobLoader.ts`: the name leaves the list of shipped jobs that need no grounding.
- Three pages of the documentation no longer name the job.
- Tests: both copies present with one off and one on, in both directions and over two updates; each shipped text alone; our text in the user folder; changed instructions in either place.

## 1. Over-block

A copy of the job with our exact text is removed even if its interval was changed. That is decided: the interval is no sign that somebody wants the instructions.

## 2. Under-block

A copy with changed instructions keeps running and keeps writing items. That is meant: it belongs to the person who changed it.

## 3. Level-of-abstraction fit

At the installer, which already retires defaults that no longer ship and runs before the step that converts old jobs.

## 4. Signal vs authority compliance

No authority over a message or a session. The installer decides only about texts we shipped ourselves.

## 4b. Judgment-point check

No judgment: a checksum either matches one of our texts or it does not.

## 5. Interactions

The installer runs first in an update, then the step that adds missing defaults (the job is no longer among them), then the conversion of old jobs (the entry is gone). The schedule file stays with the mark retired and switched off, as for every default removed before.

## 6. External surfaces

Fewer model sessions. No new call to anything outside.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

The list of action items no longer fills with guesses from conversations. The jobs page shows the old job as retired.

## Self-action
unbounded-self-action: this removes a repeating action; the removal itself runs once per update and finds nothing the second time.

## Simplest robust route
simplestRobustRoute: this is it: stop shipping the job, and clear the copies that would bring it back.

## 7. Multi-machine posture
machine-local BY DESIGN: each machine cleans its own files at its own update; a machine that takes over the jobs later no longer starts the old one.

## Team posture
Conversations are no longer read by this job.

## 8. Rollback cost
Revert the commit. Nothing new is stored. One entry leaves jobs.json. The items already stored stay.

## Seen before

- **Searched:** pull requests that name the job, the history of both files that shipped it, the installer, the loader and the conversion of old jobs
- **Found:** #3908 (closed) would have made the job read better sources; #2059 made it prove its own bookkeeping
- **Differs:** both kept the job. Real promises run over the commitments route, which this change does not touch.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), who also recommended this change. Asked for on 2026-12-24; the answer is recorded in the pull request's description.
