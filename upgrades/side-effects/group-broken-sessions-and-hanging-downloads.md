# Side-Effects Review — Group: a session that broke off reads as failed, and a download that hangs is started again

**Version / slug:** `group-broken-sessions-and-hanging-downloads`

**Change class:** correction — corrects: observed: the standards job on main ran into its 15-minute limit while its download hung; a session outside a scheduled job that ended with an error was stored as completed — surface: .github/workflows/ci.yml and scripts/standards-coverage.mjs and src/core/SessionManager.ts

1. **Harm, one per member:** (1) The job for the coverage of the standards was cut off at its 15-minute limit because its download of the repository hung, on 27 December 2026 from 04:53:46Z to 05:08:44Z, and the run on main ended red. That is one case in the last 600 runs of this workflow, since 24 December. (2) A session that is not a scheduled job and ends with an error is stored as completed. The logs since 23 August 2026 hold 8 Codex sessions, on 6 and 12 December, and 58 Claude Code sessions of this kind.
2. **Smallest change:** (1) The two git settings that the other three downloads of the full history already have, and the guard of this job now expects exactly these two. Its exception in the test goes away. (2) One line: the stored status follows the exit code alone. The repair of 22 December did this for scheduled jobs only.
3. **Left out:** (1) The downloads that fetch only the newest state: one of them hung in the same 600 runs, on a pull request on 25 December. (2) Two ways in which the reason for an ending can be lost, which get a change of their own, and a program that is ended by a signal and leaves no exit code, which is stored as before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A download that hangs is ended after a minute and tried again | group-broken-sessions-and-hanging-downloads.md | upgrades/side-effects/broken-sessions-and-hanging-downloads.eli16.md |
| The stored status follows the exit code, also outside a scheduled job | group-broken-sessions-and-hanging-downloads.md | upgrades/side-effects/broken-sessions-and-hanging-downloads.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen in use or measured, and they are independent. One test run serves them. Each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A download that stays under one million bytes a second for a whole minute is ended, also when it would still have finished; at that speed the history takes about 16 minutes and the job has 15. A person who ends a program in a way that makes it leave an error code sees a failed session, although nothing went wrong.
2. **Under-block:** A download of only the newest state can still hang. A program that ends without an error code but did not do its work is still completed. A session outside a job whose exit code nobody could read is stored as completed, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. One change records a fact and blocks nothing; the guard of the test job is as strict as before and expects exactly two more settings. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The guard of the job refuses any other value and any other setting on this download. The scheduler already treats a failed job as failed. A restart after a failed start and the start of a closed conversation look at the reason, which is the same as before. A failed record is kept for 60 minutes and a completed one for 24 hours, as before; the log of endings keeps code and reason.
6. **External surfaces:** One job of the test workflow on GitHub has two more settings on its download; The list of sessions shows failed for a session that ended with an error, where it showed completed.
7. **Multi-machine posture:** machine-local by design: the record of a session belongs to the computer on which it ran, as before. The other member runs only on GitHub.
8. **Rollback cost:** revert the commit, or one member's files. No stored form changes: a session stored as failed is a record that older code reads too.

## Framework generality

The stored status follows the exit code in the same way for claude-code, codex-cli and gemini-cli. The other change concerns a test job and no session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The download: with the old workflow, the old guard and the new tests, 57 of 59 cases pass and exactly the two new ones fail; with the change, joined with main, all 2392 cases of the 39 named files pass (2386 unit, 6 end to end), none skipped.
- The ending: with the old source and the new tests exactly two named cases fail, one of them in two variants; with the change, joined with main, all 765 cases of the 38 named files pass (579 unit, 141 integration, 45 end to end), none skipped. In the first run one expected word in a test was wrong; it was corrected and that file ran again.

## 6b. Operator-surface quality

No new text or button. In the list of sessions, one that broke off with an error reads as failed.

## 6c. Delight the user

A session that broke off no longer looks finished.

No page changes its form: one word in the list of sessions is another one when a session broke off.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or timer in the agent. Git ends the hanging download itself, and the download step tries again as often as it always did, inside the 15 minutes of the job.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run each), every run completed; every point is answered in the member's record: one possible point for the download, on fixed limits, answered in the text, four possible points for the ending, all answered in the text.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The last full download on GitHub has the same limit as the others

### Three questions

1. **Harm removed, and how often:** the job for the coverage of our standards was cut off at its 15-minute limit because its download of the repository hung, on 27 December 2026 from 04:53:46Z to 05:08:44Z, and the run on main ended red. That is one case in the last 600 runs of this workflow, since 24 December.
2. **Smallest change:** the two git settings that the other three downloads of the full history already have, and the guard of this job now expects exactly these two. Its exception in the test goes away.
3. **Left out on purpose:** the downloads that fetch only the newest state: one of them hung in the same 600 runs, on a pull request on 25 December.

### What is known and what is inferred

- Known: why this limit fits this job: at 1 MB a second the whole history takes about 16 minutes, and the job has 15. A download that stays slower could not finish in time.
- Known: the log shows only silence while the download hung, so it does not say whether the transfer stood still or was very slow. The limit covers both.
- Known: the download step tries up to three times. If all three are too slow, the job still fails, but after a few minutes.
- Known: the guard reads the workflow of the same change, so workflow and guard can only land together, as they do here.

### What changes

- `.github/workflows/ci.yml`: the checkout of the job `standards-coverage` gets `GIT_HTTP_LOW_SPEED_LIMIT: '1000000'` and `GIT_HTTP_LOW_SPEED_TIME: '60'`.
- `scripts/standards-coverage.mjs`: the check of the job's form expects exactly these two keys with exactly these two text values on that step.
- `tests/unit/standards-coverage-ratchet.test.ts`: the valid workflow has the two settings; no settings, a third setting and another value are each refused.
- `tests/unit/ci-workflow-timeouts.test.ts`: the case for every download of the full history no longer leaves this job out.

### 1. Over-block

A download that is only slow for one minute and would then speed up is started again too.

### 2. Under-block

A download that stays just above 1 MB a second is not ended; the time limit of the job still holds.

### 3. Level-of-abstraction fit

In the step that downloads; git itself measures the speed. The form is held by the guard that already holds the rest of the job.

### 4. Signal vs authority compliance

No permission is touched. The guard stays as strict: two named keys with fixed values, nothing else.

### 4b. Judgment-point check

None: a speed is compared with a limit, and a form with a fixed form.

### 5. Interactions

The checkout step passes the settings on to git and has its own repeats. The time limit of the job stays 15 minutes.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
The checkout step repeats a failed download by itself, at most three times; that is its own rule and is not changed.

### Simplest robust route
simplestRobustRoute: Required outcome: a download that hangs costs minutes, not the job. The other way, dropping the exact form from the guard, is out: the form keeps the job from being weakened unseen. Failure prevented: a run on main that ends red although nothing in the program is wrong. Guard: the case in ci-workflow-timeouts and the three refused forms.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: the job runs on the code host.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the last 600 runs of this workflow for downloads over five minutes, the workflow, the guard and its tests
- **Found:** the three other downloads of the full history got the same settings on 26 December (#5371); this job was left out because its guard fixes the form
- **Differs:** this change takes the guard along, so the last one is covered too.

### Constitution check

one run on this text, completed (113 standards, 27 December 2026): one possible point, on fixed limits. It asks whether a healthy download of 900,000 bytes a second is refused although it could still finish. It could not: at 1 MB a second the whole history takes about 16 minutes, and this job has 15. So a download under the limit for a whole minute has no way to finish in time at that speed, and starting it again is the only way the job can still succeed. The two values are also the same as in the three other jobs. Text not changed for it, except that this reckoning now stands under Known.

### Second-pass review

**Reviewer:** Ladder Operations (non-author): CODE PASS; a second reader, No Security Stalls (non-author): CODE PASS. Both: the guard stays as strict as before.

## Member: An ending with an error is never stored as completed

### Three questions

1. **Harm removed, and how often:** a session that is not a scheduled job and ends with an error is stored as completed. In the logs of three of our machines since 23 August 2026: 8 Codex sessions, on 6 and 12 December, and 58 Claude Code sessions.
2. **Smallest change:** one line: the stored status follows the exit code alone. The repair of 22 December did this for scheduled jobs only.
3. **Left out on purpose:** two ways in which the reason for an ending can be lost, which are repaired in a change of their own; and a program that is ended by a signal and leaves no exit code, which is stored as before.

### What is known and what is inferred

- Known: the stored reason does not change. A session that failed while starting is still recognised and started again, because that looks at the reason.
- Known: a failed record of a chat is kept for 60 minutes, a completed one for 24 hours. That rule exists and is not changed; it now applies to these records too. The log of endings keeps them longer, with exit code and reason.
- Known: a session whose exit code nobody could read, and that is not a job, is still stored as completed. Nothing shows that it failed.

### What changes

- `src/core/SessionManager.ts`: in the step that records an ending, the status is `'failed'` when the program ended with an error, and `'completed'` otherwise.
- `tests/unit/session-manager-is-session-alive-async-tristate.test.ts`: the case with one clean and one failed ending now also checks the two stored records.
- `tests/unit/dead-job-pane-cleanup.test.ts`: the case with a job and a chat that both end with code 3 expected the old exception for the chat; it now expects a failure for both.

### 1. Over-block

A person who ends a program in a way that makes it leave an error code sees a failed session, although nothing went wrong.

### 2. Under-block

A program that ends without an error code but did not do its work is still completed.

### 3. Level-of-abstraction fit

In the one step that records how a session ended. The log of endings already says it correctly there; now the stored record agrees with it.

### 4. Signal vs authority compliance

No permission is touched. The change records a fact and blocks nothing.

### 4b. Judgment-point check

None: a number is compared with zero.

### 5. Interactions

The scheduler already treats a failed job as failed and is not affected. The restart after a failed start and the start of a closed conversation look at the reason, which is the same as before.

### 6. External surfaces

The list of sessions, on the dashboard and through the server, shows 'failed' for a session that ended with an error, where it showed 'completed' before. Nothing is sent and nothing leaves the machine.

### 6b. Operator-surface quality

The owner taps nothing new. In the list of sessions, one that broke off with an error now reads as failed, which is what happened.

### 6c. Delight the user

A session that broke off no longer looks finished.

### Self-action
Nothing acts by itself because of the new status.

### Simplest robust route
simplestRobustRoute: Required outcome: what broke off never looks finished. The other way, an exception for Codex only, is out: the same line decides for every program, and the exception would leave Claude Code sessions wrong. Failure prevented: work that stopped with an error is taken for done. Guard: the two test cases, one with a real terminal program.

### 7. Multi-machine posture
machine-local BY DESIGN: The record belongs to the machine on which the session ran, as before. Reason: the program and its exit code exist only there.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. The stored status of a session that ended with an error outside a job is 'failed' instead of 'completed'. The form of the record does not change.

### Seen before

- **Searched:** every reader of a session's status and of its reason, the change of 22 December, the tests that expect a completed session
- **Found:** #4962 of 22 December stores a failed scheduled job as failed
- **Differs:** this change removes the exception that was left for everything else.

### Constitution check

one run on this text, completed (113 standards, 27 December 2026): four possible points. (1) A session outside a job whose exit code nobody could read is stored as completed: true, as before, and it stands under Known. This change only corrects the case in which the error code is known. (2) A session stopped by a usage limit with exit code zero would now read as completed: this cannot happen. The limit is only recognised when the exit code is known and not zero, before and after this change, and every such ending is failed. (3) Failed chat records are kept for 60 minutes instead of 24 hours: true, and under Known. It is the existing rule for failed records; the reader searched for anything that needs the record longer and found nobody, and the log of endings keeps exit code and reason. (4) The team section says only that nothing changes: that is all there is to say, because this change touches neither who can see a session nor who can act on it. Text not changed. After this run one expected word in a test was corrected, and sections 6 and 6b now say what the list of sessions shows; the program is the same.

### Second-pass review

**Reviewer:** Ladder Operations (non-author): CODE PASS. The reader searched the program and the dashboard for everything that reads a stored session's status and found nobody who needs a failed chat record for 24 hours. Afterwards one expected word in a test was corrected (a chat that ends within two minutes has the reason for a failed start); the reader read that too, and the program is the same.
