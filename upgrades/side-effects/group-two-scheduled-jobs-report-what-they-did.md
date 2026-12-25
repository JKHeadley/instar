- **Harm:** the scheduled memory export said "no entities to export" in 239 of 239 runs on one agent, although 34 entries had been written. The job that refreshes the project map always said only "done", also when it had failed. Whoever read the record of the jobs learned the opposite of the truth or nothing.
- **Smallest change:** both scripts hand the answer of the server on unchanged and print the real numbers. The map script reads its access key the same way as the export script, also when the settings hold only a placeholder. When the server refuses, the job ends as failed. Agents that already exist get the new scripts only where the old one stands there unchanged.
- **Left out on purpose:** what the two jobs do, when they run and whether they are switched on. A script that an owner has edited is not touched. A third job with a wrong sentence, the retry of feedback, is a change of its own because its cause is another one.

# Side-Effects Review — Group: two scheduled jobs report what they really did

**Version / slug:** `group-two-scheduled-jobs-report-what-they-did`

**Change class:** correction — corrects: observed: on 2026-12-23 a report (507ebac2) showed 239 of 239 runs of the memory export saying there was nothing to export, although 34 entries had been written — surface: src/commands/init.ts

## Summary of the change

Two shipped job scripts read the server answer without loss and end as failed on a refusal; existing agents get them by the checksum of the old text. Tier 1, two runtime files.

## Composition

The single member is upgrades/side-effects/two-scheduled-jobs-report-what-they-did.md, with its plain record upgrades/side-effects/two-scheduled-jobs-report-what-they-did.eli16.md and its release fragment upgrades/next/two-scheduled-jobs-report-what-they-did.md.

## Decision-point inventory

One added: the updater replaces a script only when it equals the old shipped text for this port.

## 1. Over-block

An agent whose old script differs by one character keeps the old one.

## 2. Under-block

A script that calls the server at another port than the configured one is not recognised and stays.

## 3. Level-of-abstraction fit

Simplest sound route: the wrong sentence comes from the script itself, so the script is the right place. The updater already holds the step that repairs shipped scripts.

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: the scripts run in the shell and use no model.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The step runs before older job lists are moved into the new form, as before. Prompt jobs are not looked at. A job that keeps failing is paused by the usual rule.

## 6. External surfaces

The record of the two jobs shows true sentences. A failed run now counts as failed, so the usual notice about a job that keeps failing can come for them.

## 7. Multi-machine posture

Each machine repairs its own list of jobs at the update, with its own port.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

Two jobs tell the truth about what they did. One report of 23 December 2026: 239 of 239 runs with the wrong sentence, 34 entries written.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The replacement runs once, because afterwards the old text is gone.

## Evidence pointers

tests/unit/job-script-reports.test.ts. One report of 23 December 2026: 239 of 239 runs with the wrong sentence, 34 entries written.

## Seen before

- **Searched:** the history of the shipped jobs, the step of the updater that repairs them, and open changes that touch both files.
- **Found:** one shipped script was replaced today in the same way, only if it was unchanged. That step is widened here to a small list of checksums.
- **Differs:** no new step and no second way of updating jobs.

## Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Was the failure really reproduced?** Yes. The verification lines say so: without the repair the tests run the old scripts in the shell and fail, joined with main. The reader reads the code and runs no tests; the runs are separate.

## Second-pass review

**Reviewer:** Increasing Throughput, a separate session. The builder proposed the solution and wrote the code, except the comparison by checksum in the updater: that came from the reviewer after a first package was withdrawn, so Ladder Operations is its independent reader. Ladder Operations agreed to this reading beforehand.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The old scripts stand word for word in the test and were compared with the shipped ones on main: the same, byte for byte. The updater holds only their checksums. A first version held the old text itself, and that text read the token without the required guard.
2. Only a script whose checksum equals that of the old text, with the configured port, is replaced. An edited one stays, as do times and switches.
3. A refusal and an answer without numbers both end the job as failed. The empty export keeps its own sentence.
4. The map script first still read its access key without the guard. Where the settings hold only a placeholder it would have failed at every run, while before it said "done" wrongly. One Decision Card found this; it is repaired by the reviewer in the words of the export script, and Ladder Operations reads that line. Without any key the job now fails openly.
5. The repair that landed today for the third shipped script keeps working through the same list.
