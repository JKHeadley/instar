The daily check of the reply scripts printed 'Command "tsx" not found ... skipping' on 24 and 25 December and was recorded as a success; since it was introduced on 28 April it could not run from an installed package.
The job now starts the built check, and a failure is a failed run; an update brings this to existing agents.
Left out: a repair of a changed script, which stays with the update, and old jobs that were turned into a person's own jobs.

# The daily check of the reply scripts really checks

**Change class:** correction — corrects: observed: on 24 and 25 December 2026 at 02:07 Pacific the job templates-drift-verifier printed that tsx was not found and that it skipped, and both runs stand as success in the job history — surface: the job history of templates-drift-verifier shows a line with verifier templates-drift and the number of scanned scripts

## Summary of the change

Tier 1. `src/commands/init.ts`: the job `templates-drift-verifier` starts the built check with node. The starter moves from `scripts/` to `src/monitoring/verify-deployed-templates.ts`, so that it is built and delivered. `src/core/PostUpdateMigrator.ts`: an update replaces exactly the old shipped command.

**What is checked changes too:** each agent checks its own scripts. Before, the check would have read the folders of every agent on the computer and written its finding to a place nobody reads.

The older text docs/specs/telegram-delivery-robustness.md still names `scripts/verify-deployed-templates.ts` and all agents on a computer in its section 7; this record is the newer one.

## Decision-point inventory

None added. Whether a script counts as changed is decided as before.

## 1. Over-block

It blocks nothing and repairs nothing. After three failed nights in a row the scheduler's existing notice reaches a person. That needs a machine where the check cannot start: no installed package (a pure source checkout), an older version put back that lacks the new file, or no node in the server's path. In each the notice is true; before, the job showed a false success.

## 1b. Simplest robust route

Delivering tsx with every agent would be larger than starting the built file. Removing the job would remove the false success too, but then a damaged reply script would be noticed only when an answer is lost.

## 2. Under-block

An agent whose old job was turned into one of its person's own jobs keeps the old command. An edited command is left alone. A finding is reported once for each version of a script; if the same damaged version comes back after a repair, it is not reported again. One false finding is known: whatsapp-reply.sh carries the agent's own port, so an agent on another port than 4040 gets one entry for a script nobody changed. It stands in the agent's own list and is sent to nobody.

## 3. Level-of-abstraction fit

The job starts a file, the file checks one agent, and the comparison stays where it was.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the check stays a signal: it reports and changes nothing.

## 4b. Judgment-point check

None. Checksums are compared.

## 5. Interactions

The step in the update writes the job file once, together with jobs that were missing. The conversion of old jobs classifies prompt jobs only, so this script job loses nothing. The finding goes to the agent's own degradations.json, which its digest reads. The server writes the same file without a lock, as before; the check writes to it only when it finds something new, so a lost entry needs two writes in the same moment.

## 6. External surfaces

None. The check sends no message.

## 6b. Operator-surface quality

The job history shows how many scripts were looked at, or a failed run.

## 6c. Delight the user

A reply script that was damaged is found before a reply is lost.

## 7. Multi-machine posture

The job runs on the machine in charge and checks the scripts there. A standby machine runs no jobs, so its scripts are not checked until it takes over. That was so before.

## 8. Rollback cost

A revert. An agent that already has the new command then lacks the file, and its nightly run fails visibly until the next update; the old command would have to be written back.

## Self-action

None is added. The job runs once a day, as before. A failed run is tried again under the scheduler's existing limit.

## Related work

#104, which introduced the check.

## Seen before

No earlier repair was found.

## Class-Closure Declaration

n/a: no recurring defect class is claimed.

## Tests

Unit: the command is run by /bin/sh in an agent's folder, as the scheduler does, and starts the built check from the agent's own install; it fails when the check fails and when the package lacks it; a changed script is reported once in the agent's own list and a neighbour is left alone; a shipped script causes no finding; an update replaces the old command, brings missing jobs in the same write, keeps hour and off switch, and changes nothing the second time; an edited command stays. By hand, against a complete build of this change: the shipped command found a changed script, reported it once in two runs, and failed when the file was missing. The existing integration and end-to-end cases for delivered jobs run in the focused list. No route changes.

## Constitution check

One run at 03:28 Pacific on 25 December on the side-effects record and the patch, by the session for constitutional alignment, 112 standards, five advisory findings. They led to three corrections of the record and one more trial; the code stayed as it was.

- **"Judgment Within Floors" (Rule 57):** the same damaged version is not reported a second time after a repair. That is the older rule of one report for each version; the record now says so.
- **"Verify the State, Not Its Symbol" (Rule 26):** the command looks for the folder of the package, not for the file. If the file is missing, the run fails visibly, and a test holds that. Falling back to another installed version would compare with the wrong scripts.
- **"Bug-Fix Evidence Bar" (Rule 70):** the shell cases use a stand-in for the built file. The shipped command was therefore also run against a complete build: it found a changed script, reported it once, and failed without the file.
- **"Cross-Machine Coherence" (Rule 31):** right; a standby machine runs no jobs. The record claimed otherwise and is corrected. It was so before this change.
- **Nothing that mattered is silently lost:** the list of problems is written without a lock by the server and by this check, as before. The check writes only when it finds something new, and the record now names it.

## Second-pass review

**Reviewer:** Ladder Operations, who did not write this change, read all of it on 25 December 2026 and saw no accident in the update step. Its conditions are met: type and whole text are compared, only the command is replaced, everything is written at once, and only one text was ever shipped. It named the three cases of a true failure and the one false finding above.
