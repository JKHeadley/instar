# Side-Effects Review — Group: three chance failures of test jobs less

**Version / slug:** `group-three-chance-failures-less`

**Change class:** no-behaviour-change — test jobs and test preparation only: a repeated download, a free port for the Windows check and one download switched off

1. **Harm, one per member:** (1) Two GitHub jobs of main ended before their first test, on 22 December 2026 (HTTP 429) and on 23 December 2026 (HTTP 504), because the host of the small test model was asked once. (2) The job `Desktop Windows package` failed four times from 21 to 24 December 2026 with `transport probe failed`, once on main and three times on a proposed change. (3) The job `UX assertions (messaging E2E)` ended on 24 December 2026 (ETIMEDOUT) while it fetched files for a graphics card that no test uses: one failure in 199 runs since 10 December.
2. **Smallest change:** the preparation of the test model asks up to three more times after a busy answer, inside the time it already had; Windows names the free port and the harmless question is repeated after a late answer; and the package's own switch leaves the download out on one installing step.
3. **Left out:** errors of the network itself during the model download, because none was counted; a longer wait at the start of the Windows helper, because nothing was listening for 15 seconds; and the two workflows that publish a version, because no failure of this kind was counted there. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Only after the answers 429 and 5xx, inside the same time budget | group-three-chance-failures-less.md | upgrades/side-effects/three-chance-failures-less.eli16.md |
| The same question must still be answered | group-three-chance-failures-less.md | upgrades/side-effects/three-chance-failures-less.eli16.md |
| The same job runs, and no check is removed | group-three-chance-failures-less.md | upgrades/side-effects/three-chance-failures-less.eli16.md |

The three members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** three small repairs of test jobs without a shared file; one test run serves them. Each can be undone alone.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders. The group has a screen because the first member changes the preparation that every lane goes through before its first test.
- **Interactions between the members:** none. The preparation of the model, the Windows check and one step of another workflow are three separate paths.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** a model file that is missing or has a wrong checksum still ends the preparation at once; a Windows helper that does not answer still turns the job red.
3. **Level of abstraction:** each repair stands where the failure happened: in the downloader, in the smoke script and on the installing step.
4. **Signal vs authority:** no authority changes. These are test jobs. See docs/signal-vs-authority.md.
5. **Interactions:** a busy model host can lengthen a preparation by up to 63 seconds of waiting, never past the budget it already has.
6. **External surfaces:** the jobs on GitHub. No installed file, route or setting changes.
7. **Multi-machine posture:** machine-local by design: each test machine prepares its own model and starts its own helper.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Migration

Nothing to migrate: no installed file changes.

## Self-action

unbounded-self-action: the download is repeated three times at most and the probe has its fixed number of tries, both inside limits that existed before. No timer or job is added.

## Tests

- Model: the changed test on the old code, exactly the four new cases red of 25; with the repair 56 of 56 unit cases and 1 of 1 integration case pass, none skipped. No busy answer of the real host was brought about.
- Windows: with the old script the three new cases fail, 3 of 3; with the repair 1,130 cases of 40 files pass, none skipped. The Windows run itself comes on GitHub after the landing.
- UX job: the changed test on the old code, exactly one red of 19, and it names the step; with the repair 1,117 cases of 37 files pass, none skipped.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Three repeats at most, inside the existing budget.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** #5101 switched the graphics card download off on six jobs of the main workflow.
- **Differs:** this job installs its packages in another workflow and was missed; the other two causes were not part of it.

## Constitution check

Checked once for each change on 24 December 2026. Every possible finding is answered in the member's record or its hand-in; for the switched-off download: no whole installation ran on a real Linux machine before the landing, the part that failed was run as Linux x64 for the earlier change, and the first proposed change after the landing shows the rest.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: The model download asks again when its host is busy

### Three questions

1. **Harm removed, and how often:** two jobs of main on GitHub ended before their first test: on 22 December 2026 (05:04Z, `HTTP 429` for `config.json`) and on 23 December 2026 (12:26Z, `HTTP 504` for `onnx/model.onnx`). Both logs were read.
2. **Smallest change:** the preparation asks up to three more times, after 5, 15 and 45 seconds, only after the answers 429 and 5xx, and never past the time budget it already has.
3. **Left out on purpose:** errors of the network itself, because none was counted; and a store for the model on GitHub, because asking again is smaller.

### What is known and what is inferred

- Known: the model is fetched once before the tests start. Our own machines keep it, so there it is not fetched again; a machine of GitHub is new each time.
- Known: both answers mean that the host is busy or that a server behind it did not answer in time.
- Not known: how long such a spell lasts. If it outlasts the waits, the job fails as before, with the same message.

### What changes

- `tests/setup/real-embedding-cache.mjs`: the downloader is now a named function, so that the tests reach the real one, and it marks the answers 429 and 5xx. The preparation repeats only marked answers. The lock of the preparation renews itself every 5 seconds, so a wait does not make it look abandoned. A missing file (404), a wrong checksum and a file that is too large still end the preparation at once.
- `tests/unit/real-embedding-test-cache.test.ts`: four more cases: busy twice and then good; busy four times; no time left for the wait; 404.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A host that stays busy is noticed about a minute later than before.

### 3. Level-of-abstraction fit

In the preparation, which is the only place that downloads this model.

### 4. Signal vs authority compliance

No authority: test setup only.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

Several test runs on one machine share the lock of the preparation; a second one waits for it up to 240 seconds, as before.

### 6. External surfaces

Up to three more requests to the host of the model, only when it is busy.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
the repeat is bounded: three times, inside the existing budget.

### Simplest robust route
simplestRobustRoute: If the last try fails too, the job is red and names the answer of the host.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine; it matters where the model is not stored yet.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** all failed jobs on GitHub since 21 December 2026, the history of the file and every test that names it
- **Found:** one test file for the preparation, with a stand-in for the download
- **Differs:** it had no case for an answer of the host.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Read on 2026-12-24: the code passes; the package is asked for.

## Member: The Windows package check gets a free port and a second answer

### Three questions

1. **Harm removed, and how often:** the job `Desktop Windows package` failed four times, on 21, 22, 23 and 24 December 2026, each time with `transport probe failed`: once on main, three times on a proposed change. All four logs were read. Three times nothing listened during all five tries, over 15 to 16 seconds; once the companion accepted the request and answered too late.
2. **Smallest change:** Windows names the free port instead of a guess between 45000 and 55000; the harmless probe is also repeated after a late answer; a failure says whether the companion still runs.
3. **Left out on purpose:** a longer wait at the start and more tries: nothing was listening for 15 seconds, so waiting does not help there.

### What is known and what is inferred

- Known: the same program had passed its own self-test seconds before, on the same machine, in all four runs.
- Known: Windows keeps ranges of ports reserved, and a program that asks for one of them cannot listen; it then ends.
- Likely, not shown: the guessed port lay in such a range or was in use. The old job did not say whether the companion still ran.
- Not run: a trial on a real Windows machine. The first run on GitHub with this change is the proof; if the job fails again, its message now names the state of the companion.

### What changes

- `.github/workflows/ci.yml`: the job opens a listener on port 0, reads the port that Windows gave, closes it and starts the companion there. When the probe fails, the message says `companion still runs` or `companion ended` with its exit code.
- `tests/e2e/windows-desktop-local-transport-smoke.mjs`: the five tries now also count for a late answer. Each try is freshly signed, and a probe changes nothing.
- `tests/unit/windows-desktop-smoke-probe.test.ts` (new): runs the real script with a stand-in for PowerShell: two failed tries and then a good one; five late answers; an answer that stays; and the text of the job.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A companion that is always late at its first request, but not at its second, no longer turns this job red.

### 3. Level-of-abstraction fit

In the job that starts the companion; the shipped scripts are not touched.

### 4. Signal vs authority compliance

No authority. No check is removed; every later step of the job is unchanged.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

The installer step uses the same port variable and accepts ports up to 65535.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: the failure message now tells which of the two causes it was.

### 7. Multi-machine posture
machine-local BY DESIGN: only the Windows machines of GitHub.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** all failed jobs on GitHub since 21 December 2026, the history of the script and every test that names the job
- **Found:** an earlier repeat for a companion that does not listen yet
- **Differs:** it did not cover a late answer, and more tries cannot help on a port that cannot be used.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-24: the code passes; the package is asked for.

## Member: The UX job leaves the graphics card files out

### Three questions

1. **Harm removed, and how often:** the job `UX assertions (messaging E2E)` ended in `Install dependencies` on 24 December 2026 (03:36Z) with `ETIMEDOUT`, while `onnxruntime-node` fetched files from nuget.org: one failure in 199 runs of this workflow since 10 December. It is the seventh job lost to this download since 22 December; the other six were in `ci.yml`.
2. **Smallest change:** the package's own switch, `ONNXRUNTIME_NODE_INSTALL: skip`, on the one step of this workflow that installs packages with their scripts.
3. **Left out on purpose:** `development-release.yml` and `publish.yml` install with scripts as well; no failure of this kind was counted in them.

### What is known and what is inferred

- Known: this change completes the repair of `ci.yml`, which looked only for `npm ci`; this workflow installs with pnpm and was missed. It is no new defect.
- Measured on 24 December 2026 for that repair: the installation script of the same version (1.30.0), run with the system reported as Linux x64 and every network call caught, called nuget.org without the switch and made no call with it.
- Not run: a whole installation with pnpm on a real Linux machine with the switch. The first proposed change after the landing shows it.

### What changes

- `.github/workflows/ux-impact-pr-gate.yml`: the switch stands on the step `Install dependencies`.
- `tests/unit/ci-workflow-timeouts.test.ts`: one more case goes through all steps of this workflow that install with scripts and names those without the switch.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A test that needed a graphics card would not find these files. This job runs one messaging test, which needs none.

### 3. Level-of-abstraction fit

On the installing step, as in `ci.yml`.

### 4. Signal vs authority compliance

No authority. No check is removed or made weaker; the same test runs.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

The type line of the test file is changed in the same words as in the repair of `ci.yml`; the two were joined without a conflict.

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

- **Searched:** all failed jobs on GitHub since 21 December 2026 and every installing step in all workflows
- **Found:** the same switch, prepared for `ci.yml`
- **Differs:** that repair did not cover this workflow.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-24: the code passes; the package is asked for.
