# Side-Effects Review — Group: three causes of a second try less

**Version / slug:** `group-three-second-tries-less`

**Change class:** correction — corrects: observed: on 24 December 2026 the look for left-over workers counted a process that was already ending, and a check of main needed a second try; between 22 and 24 December 2026 six jobs on GitHub ended during the package installation while files for a graphics card were fetched; and on 20 and 21 December 2026 two chat tests needed a second try because Chrome did not answer at its start — surface: the single run of a failed test file, the CI workflow on GitHub and two tests with a real browser

1. **Harm, one per member:** (1) On 24 December 2026 a check of main needed a second try because the look for left-over workers counted a process that was already ending; 26 of 1,400 looks measured on a Mac showed such a process. In the program itself such a sighting throws a finished diagnosis away. (2) Between 22 and 24 December 2026 six jobs on GitHub ended during the package installation, each while files for a graphics card were fetched that nobody uses; two runs of main were red through this alone. (3) On 20 and 21 December 2026 two chat tests needed a second try because Chrome did not answer at its start.
2. **Smallest change:** the look also asks for the state of each process and does not count one that is ending; the package's own switch leaves the download out on the six Linux jobs; and two tests start Chrome through the helper that exists for this error.
3. **Left out:** the other look at a process group, which already looks twice; the workflows that publish a version; and why Chrome or the server of the files sometimes does not answer. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A living worker still ends the group | group-three-second-tries-less.md | upgrades/side-effects/three-second-tries-less.eli16.md |
| Only after exactly one named error, and only once | group-three-second-tries-less.md | upgrades/side-effects/three-second-tries-less.eli16.md |
| The same jobs run, and no check is removed | group-three-second-tries-less.md | upgrades/side-effects/three-second-tries-less.eli16.md |

The three members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each removes one cause of a second try or of a red run; one test run serves them. Each can be undone alone.
- **What was tested, and what not:** no separate test run of this group was made before the pull request (no screen), because it is small and its members share no file. For it stand the members' own runs named under Tests, each read by a non-author, and, on the exact joined tree, the types and the tests that touch the changed files. The full test run decides before the landing.
- **Interactions between the members:** none. The look at processes, two browser tests and the workflow on GitHub are three separate paths.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** nothing new is refused. Fewer finished diagnoses are thrown away.
2. **Under-block:** a worker that hangs for good while ending is no longer reported; it can run nothing any more, and the leader of the group is still waited for. A Chrome that is silent at one start in two no longer turns the two tests red. A test that needed a graphics card would not find its files; none does.
3. **Level of abstraction:** the one place that reads the listing, the helper that exists for this error, and the package's own switch on the steps that install.
4. **Signal vs authority:** no new authority, and no check is removed or made weaker. See docs/signal-vs-authority.md.
5. **Interactions:** the switch reaches only this workflow, not the published program and not our own machines. The job of the standards check stays untouched.
6. **External surfaces:** one download from nuget.org less for each installation on GitHub.
7. **Multi-machine posture:** machine-local by design: each machine looks at its own processes and its own browser.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Framework generality

None of the three has a branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: the program gets no new loop, timer or retry. In two test files each start of the browser may be repeated once, only after one named error.

## Tests

- Ending process: measured with both readings on the same listings, 18 of 800 looks before and 0 of 800 after.
- Chat tests: with a real Chrome all 7 integration and 6 end-to-end cases pass, none skipped.
- Installation: with the switch the package's script ends without a call to the network; without it the script calls nuget.org at once. A whole installation on a real Linux machine has not been run; the first run of main on GitHub shows it.

## 6b. Operator-surface quality

No page, button or message changes.

## 6c. Delight the user

Nothing a person sees.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The program gets no loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** #5058 repaired how the look reads a process's name. The helper for Chrome was written for the passkey tests. The release workflow repeats an installation that fails.
- **Differs:** a process that is listed while it ends, two test files that did not use the helper, and a download that is left out instead of repeated.

## Constitution check

Checked once for each change on 24 December 2026. Every possible finding is answered in the member's record or its hand-in; for the two browser tests: one more start is a test's patience, not a rule of the program, and two silent starts in a row still turn the test red.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: A process that is ending is not a survivor

### Three questions

1. **Harm removed, and how often:** one second try of `tests/integration/localVerify/diagnosisProcessGroup.test.ts` on 24 December 2026, in the check of main 30e6940a that already held the repair of #5058 (its message says `aborted: true`). Measured on a Mac: 26 of 1,400 looks showed such a process; in a second measurement, both readings on the same listings, 18 of 800 before and 0 of 800 after.
2. **Smallest change:** the listing also asks for each process's state, and one that is already ending (`E` on macOS) or has ended and is not yet collected (`Z`) is not counted.
3. **Left out on purpose:** the sibling in `src/localVerify/orchestratorSeams.ts`. It already looks a second time since #5058.

### What is known and what is inferred

- Known: the listing showed a child of the group's leader in the state `E`; it was gone a moment later.
- Known: in the program, such a sighting ends the group, waits 5 s and throws a finished diagnosis away as `timeout-or-cancelled`.
- Inferred: the miss of 24 December had this cause. Its message fits, but the run did not keep the listing.

### What changes

- `src/localVerify/diagnosisSeams.ts`: the process listing has one more column, the state; a row with `E` or `Z` in it does not count as a surviving worker.
- `tests/unit/localVerify/diagnosisSeams.test.ts`: the sample rows carry the new column, and one new case holds the ending process.

### 1. Over-block

None. Fewer good diagnoses are thrown away.

### 2. Under-block

A worker that hangs for good while ending would no longer be reported. It can run nothing any more, and the leader of the group is still waited for.

### 3. Level-of-abstraction fit

At the one place that reads the listing.

### 4. Signal vs authority compliance

No new authority. The group is still ended when a living worker is found.

### 4b. Judgment-point check

No judgment: a fixed reading of the state the system reports.

### 5. Interactions

On Linux only `Z` applies; the state `E` does not exist there. A listing without the leader still answers "unknown", as before.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
unbounded-self-action: no loop, timer or retry.

### Simplest robust route
simplestRobustRoute: this is it: the listing already goes through this function; it asks for one more column.

### 7. Multi-machine posture
machine-local BY DESIGN: each machine looks at its own processes.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the history of both files that look at a process group, and the second tries of the checks of main since 23 December
- **Found:** #5058, which made the look accept a name in brackets such as `(ps)`
- **Differs:** #5058 repaired how the name is read; this one repairs a process that is listed while it ends. The code is older than #5058.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Read on 2026-12-24: the code passes; the package is asked for.

## Member: Two chat tests start Chrome once more

### Three questions

1. **Harm removed, and how often:** two second tries in checks of main: `web-chat-durable-outbox-alive` on 20 December 2026 (05:47Z) and `console-chat-outbox-browser` on 21 December 2026 (19:39Z), both with `cdp-timeout:Target.setAutoAttach` when Chrome was started again on the same profile.
2. **Smallest change:** both files open Chrome through `passkeyOpener` from `tests/helpers/passkeyStart.ts`, which closes the silent browser and starts it once more, only after exactly this error.
3. **Left out on purpose:** why Chrome sometimes does not answer at its start. The limit of the start itself is not changed.

### What is known and what is inferred

- Known: both misses carry the same error at the same step, the start after a close.
- Known: the helper has been used in this way in the passkey tests.
- Not known: what kept Chrome from answering. It has not been brought about on purpose.

### What changes

- `tests/e2e/web-chat-durable-outbox-alive.test.ts` and `tests/integration/console-chat-outbox-browser.test.ts`: each opening of the browser may be repeated once, only after `cdp-timeout:Target.setAutoAttach`. The allowance is for each opening, not for the file. The browser that did not answer is closed first and stays on the list that is cleaned up at the end. All checks are unchanged.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A Chrome that is silent at one start in two would no longer turn these two tests red. The passkey tests keep a record of such starts.

### 3. Level-of-abstraction fit

In the helper that exists for this error.

### 4. Signal vs authority compliance

No authority: test files only.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

The helper is used as it is; it is not changed here. On main it has since been extended by #5081; the function used here is the same.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: If a start fails twice in a row the test is red, and that is worth reading.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine that runs these tests.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the second tries of the checks of main since 16 December and every test that starts a real Chrome
- **Found:** the helper, written for the passkey tests with the same error
- **Differs:** these two files did not use it.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Read on 2026-12-24: the code passes; the package is asked for.

## Member: The installation leaves the graphics card files out

### Three questions

1. **Harm removed, and how often:** six jobs in six runs on GitHub ended in `npm ci` between 22 December (12:16Z) and 24 December 2026 (17:39Z), each with `ETIMEDOUT` in the installation script of `onnxruntime-node`. All six logs were read. Two of the runs of main were red through this alone.
2. **Smallest change:** the package's own switch, `ONNXRUNTIME_NODE_INSTALL: skip`, on the six Linux steps that install packages with their scripts.
3. **Left out on purpose:** the workflows that publish a version. One of them repeats the installation by itself, and of its last 200 runs since 21 December 2026 one failed, in another step. A repeat of the download was left out too: the files are not needed at all.

### What is known and what is inferred

- Known: on Linux x64 the package downloads files for NVIDIA graphics cards; its own script ends at once when the switch says `skip`.
- Measured on 24 December 2026: the installation script of the same version (1.30.0) was run with the system reported as Linux x64 and every network call caught. Without the switch it called nuget.org at once; with `skip` it ended with code 0 and made no call.
- Known: the library for the ordinary processor lies in the package itself.
- Not known: why nuget.org did not answer. A whole installation on a real Linux machine with the switch has not been run; the first run of main on GitHub after the landing shows it.

### What changes

- `.github/workflows/ci.yml`: the switch stands on the installation step of six jobs: lint, unit, integration, e2e, contract and build. A setting for the whole workflow would be shorter, but the guard of the standards check refuses one, and rightly: nothing from outside may reach that job.
- `tests/unit/ci-workflow-timeouts.test.ts`: one more case goes through all Linux jobs and names each installing step without the switch. A new job is covered too.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A test that needed a graphics card would not find these files. No test asks for one, and the machines have none.

### 3. Level-of-abstraction fit

On the installing steps, so that the job of the standards check stays untouched.

### 4. Signal vs authority compliance

No authority. No check is removed or made weaker; the same jobs run.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

The jobs that install without scripts are not affected. The setting reaches only this workflow, not the published program and not our own machines.

### 6. External surfaces

One download from nuget.org less for each installation.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: this is it: the download that failed is no longer made.

### 7. Multi-machine posture
machine-local BY DESIGN: only the machines of GitHub.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the workflow and its history, the open changes, and every place in our files that names the switch
- **Found:** the release workflow, which repeats the installation when it fails
- **Differs:** the CI workflow has no repeat, and leaving the download out is simpler than repeating it.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Read on 2026-12-24: the code passes; the package is asked for.
