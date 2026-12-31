# Side-Effects Review — Group: ordinary releases leave the public version alone, and it moves at most once a day

**Version / slug:** `group-public-updates-come-once-in-a-day`

**Change class:** correction — corrects: observed: every ordinary release could trigger a download for everyone following public updates, and keeping the public version fixed could cause the next release to reuse a version number; every computer that updates by itself loaded the whole program again, about 31 megabytes, after every single landing — surface: the publication of releases and the updates that install themselves

1. **Harm, one per member:** (1) Every ordinary release could trigger a download for everyone following public updates. Keeping the public version fixed could also cause the next release to reuse a version number. (2) Every landing became the public version. Every agent that updates by itself loaded about 31 megabytes each time.
2. **Smallest change:** (1) Publish the packed release with the fleet tag and allocate version numbers from stable registry versions and consumed release tags. LIVE: on with the first publication using this change. (2) One workflow started by hand with one write at the package registry, and one script that decides. Nothing in the program itself. LIVE: the workflow counts from the landing, and the public version moves with its first start.
3. **Left out:** (1) The fleet tag does not restrict access. Anyone with registry access can still install a numbered release. Public promotion is a separate step. (2) No switch of our own to stop it, because the code host can disable a workflow. No record of installations and no new right at the package registry.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Publish numbered releases without moving the public update channel | group-public-updates-come-once-in-a-day.md | upgrades/side-effects/public-updates-come-once-in-a-day.eli16.md |
| The public version moves at most once a day | group-public-updates-come-once-in-a-day.md | upgrades/side-effects/public-updates-come-once-in-a-day.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** the first keeps ordinary releases away from the public version, and the second is the only way that moves it afterwards; neither may land without the other, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the publication a revert does. To stop the daily move the workflow is disabled.

## Side-effects questions

1. **Over-block:** A missing or incorrect tag stops the publication. A run that dies after it has written the day has used up that day, although nothing moved.
2. **Under-block:** If the registry cannot supply a usable list, no number is given out; before, the release job could go on with 0.0.0. A fault that shows only after more than two hours of running is still announced.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No new permission for the publication. Only the release account can start the daily move, on the main line; the key of the registry is in one step. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Every updater still requires a strictly newer public version, so a public version that lags cannot trigger a downgrade. The move takes only a version that the ordinary publication has already published, that is newer, not withdrawn and signed.
6. **External surfaces:** The ordinary publication writes the mark fleet at the package registry instead of the public one; The daily move writes one tag in the repository and the public mark at the package registry.
7. **Multi-machine posture:** Every computer still installs a release by its exact number when it is told to. Two computers that ask at once get one move, because the tag of a day can be created only once.
8. **Rollback cost:** revert the commit, or one member's files. A revert before the next publication brings the old way back; a release that is already published stays published. The workflow can be disabled; a version that was announced stays announced, and the way on is a newer one.

## Framework generality

Releases are published the same way for every agent program. The daily move is one for all agent programs.

## Self-action

unbounded-self-action: no timer or job is added; the daily move is refused when that day already has one, and its reading back ends after 40 looks in ten minutes.

## Tests

- Without the change and joined with the main line 17 of the 137 cases of the five test files fail, as expected. With it all 1442 cases of the 18 named files pass on a Mac; one more is switched off in the main line itself.
- All 134 cases of its 9 files pass joined with the main line, and the 54 cases of the one file that needs a Mac. With every check switched off on purpose 12 of the 16 cases of the new test file fail. A real move of the public version has not been observed yet.

## 6b. Operator-surface quality

No page for the publication. No page for the daily move.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer is added. The daily move is started from outside, moves the public version at most once a day, and reads its result back at most 40 times in ten minutes. A publication that fails is reported and not tried again from a folder. The daily move reads its result back at most 40 times in ten minutes and is never repeated by itself.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The packed file and the reader of consumed numbers were there; the public mark no longer tells the next number. The workflow that withdraws a version has the same shape; this one counts the day.

## Constitution check

Checked for each change by 29 December 2026 (one check for the publication; one check for the daily move), every run completed; every point is answered in the member's record: One completed check for the publication with two questions, both answered in its record, One completed check for the daily move with eight points, each answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Publish numbered releases without moving the public update channel

- **Harm:** Every ordinary release could trigger a download for everyone following public updates. Keeping the public version fixed could also cause the next release to reuse a version number.
- **Smallest change:** Publish the packed release with the fleet tag and allocate version numbers from stable registry versions and consumed release tags.
- **Left out on purpose:** The fleet tag does not restrict access. Anyone with registry access can still install a numbered release. Public promotion is a separate step.

### Summary of the change

Publish the packed release with the fleet tag and allocate version numbers from stable registry versions and consumed release tags.

### Decision-point inventory

A missing or incorrect tag stops publication. All three publish calls carry the archive and fleet tag. Signed candidates check the highest stable version and reject unexpected tag changes.

### 1. Over-block

The fleet tag does not restrict access. Anyone with registry access can still install a numbered release. Public promotion is a separate step.

### 2. Under-block

A missing or incorrect tag stops publication. All three publish calls carry the archive and fleet tag. Signed candidates check the highest stable version and reject unexpected tag changes.

### 3. Level-of-abstraction fit

Simplest sound route: If the registry cannot supply a usable list, allocation stops. The previous workflow could continue with 0.0.0.

### Framework generality

Publish the packed release with the fleet tag and allocate version numbers from stable registry versions and consumed release tags.

### 4. Signal and authority

Each updater still requires a strictly newer public version. Installing a specific release by number still works. A public version that lags cannot trigger a downgrade. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The installer and post-publish smoke test can select exact versions. The candidate route uses an exact archive. The tier resolver receives the stable comparison number from its caller.

### 6. External surfaces

People using automatic updates and maintainers publishing numbered releases.

### 7. Multi-machine posture

Each updater still requires a strictly newer public version. Installing a specific release by number still works. A public version that lags cannot trigger a downgrade.

### 8. Rollback cost

Revert the change before the next publication. Reverting cannot undo a release already published or move a registry tag.

### Conclusion

Publish the packed release with the fleet tag and allocate version numbers from stable registry versions and consumed release tags. After the next release, verify the exact archive, both tags and the next version calculation. Tests use local substitutes for publication.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. After the next release, verify the exact archive, both tags and the next version calculation. Tests use local substitutes for publication.

### Evidence pointers

tests/unit/npm-publish-hold-hint.test.ts, tests/unit/release-local-parity.test.ts, tests/unit/release-local-steps.test.ts, tests/unit/resolve-publish-version.test.ts, tests/unit/signed-candidate-release.test.ts. After the next release, verify the exact archive, both tags and the next version calculation. Tests use local substitutes for publication.

### Seen before

- **Searched:** .github/workflows/publish.yml, scripts/publish-npm-release.sh, scripts/release-local.mjs and scripts/resolve-publish-version.mjs
- **Who calls it:** Automated releases and the local release command.
- **Reused:** The existing registry reader and version resolver.
- **Not used:** The public default cannot establish the newest published number.

### Constitution check

The review checked 113 standards and raised two questions.

- **Release verification.** The release checklist below belongs to the first publication carrying this change. The release maintainer records the tag values before publication, compares the archive by exact version, verifies fleet and latest after publication, and checks the next allocation without publishing a second package. The evidence belongs with that publication receipt. A failed comparison needs investigation before the next release. Until a real publication has that receipt, only the simulated paths have been tested.
- **Simplest robust route.** The publisher already has a packed file and a resolver for consumed numbers. Keep both. Require the fleet tag before calling npm and a usable registry response before allocating a version. Use the existing registry history and the highest consumed release tag to avoid a separate counter or a second publication. The release ends with one published version, the fleet tag pointing to it and the default public tag unchanged. A failed publish is reported without any retry from a directory.

### Second-pass review

**Reviewer:** Ladder Operations
**Verdict:** PASS on the code.

The combined change keeps the packed file and fleet tag on all three publish paths. The reviewed files and tests match the accepted combined version. The signed candidate checks use the newest stable number while the public tag stays behind.

The test “advances twice even when the first release tag could not be pushed” stops before its assertion on the old version because the change introduces the highestPublishedVersion function.

The baseline uses only the five files run on the Mac mini, where the GitHub CLI status check was skipped as on both reference Macs and was outside the 17 expected failures.

The four release files and five test files match between the original base and the replacement base. The original type and test results therefore cover the same change. The combined release still needs its own checks.

This change goes first in the same group as the daily promotion workflow. The first promotion requires a manual start after the candidate has run overnight. Until then the previous public version stays available. A maintainer will check the registry before and after publication, including both tags and the exact numbered package. No test publication was made.
The five edited tests passed on GitHub Linux in fleetmark6LG.

Tier 1. Runtime file: .github/workflows/publish.yml, scripts/publish-npm-release.sh, scripts/release-local.mjs and scripts/resolve-publish-version.mjs. Test file: tests/unit/npm-publish-hold-hint.test.ts, tests/unit/release-local-parity.test.ts, tests/unit/release-local-steps.test.ts, tests/unit/resolve-publish-version.test.ts, tests/unit/signed-candidate-release.test.ts.

- **Harm removed.** Every ordinary release could trigger a download for everyone following public updates. Keeping the public version fixed could also cause the next release to reuse a version number.
- **Smallest change.** Publish the packed release with the fleet tag and allocate version numbers from stable registry versions and consumed release tags.
- **Left out on purpose.** The fleet tag does not restrict access. Anyone with registry access can still install a numbered release. Public promotion is a separate step.
- **Over-block and under-block.** A missing or incorrect tag stops publication. All three publish calls carry the archive and fleet tag. Signed candidates check the highest stable version and reject unexpected tag changes.
- **Failure.** The fleet tag does not restrict access. Anyone with registry access can still install a numbered release. Public promotion is a separate step.
- **Does the server wait?** If the registry cannot supply a usable list, allocation stops. The previous workflow could continue with 0.0.0.
- **Layer and authority.** Each updater still requires a strictly newer public version. Installing a specific release by number still works. A public version that lags cannot trigger a downgrade. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each updater still requires a strictly newer public version. Installing a specific release by number still works. A public version that lags cannot trigger a downgrade.
- **External surfaces.** People using automatic updates and maintainers publishing numbered releases.
- **Rollback.** Revert the change before the next publication. Reverting cannot undo a release already published or move a registry tag.
- LIVE: on with the first publication using this change

### Seen before

- **Searched:** .github/workflows/publish.yml, scripts/publish-npm-release.sh, scripts/release-local.mjs and scripts/resolve-publish-version.mjs
- **Who calls it:** Automated releases and the local release command.
- **Reused:** The existing registry reader and version resolver.
- **Not used:** The public default cannot establish the newest published number.

### Constitution check

The review checked 113 standards and raised two questions.

- **Release verification.** The release checklist below belongs to the first publication carrying this change. The release maintainer records the tag values before publication, compares the archive by exact version, verifies fleet and latest after publication, and checks the next allocation without publishing a second package. The evidence belongs with that publication receipt. A failed comparison needs investigation before the next release. Until a real publication has that receipt, only the simulated paths have been tested.
- **Simplest robust route.** The publisher already has a packed file and a resolver for consumed numbers. Keep both. Require the fleet tag before calling npm and a usable registry response before allocating a version. Use the existing registry history and the highest consumed release tag to avoid a separate counter or a second publication. The release ends with one published version, the fleet tag pointing to it and the default public tag unchanged. A failed publish is reported without any retry from a directory.

### Framework generality

Publish the packed release with the fleet tag and allocate version numbers from stable registry versions and consumed release tags.

## Member: The public version moves at most once a day

### What this change holds

Harm. Every landing became `latest` at npm, up to about a hundred times a day. Every agent that updates by itself loaded about 31 MB each time.
Smallest change. One workflow started by hand with one npm write, and one script that decides. Nothing in `src/`.
Left out. No switch of our own to stop it (GitHub's "disable workflow" is one), no record of installations, no new right at npm.

### Decision points

One. **May `latest` move to this version now?** Yes only if all of these hold: one exact published version; not withdrawn; newer than the present `latest`; its commit is named; the statement at npm says that our release workflow built exactly this file, and the signature is good; the last recorded move matches what npm says; no ordinary move is recorded for today in California.
There is no exception for an urgent repair: an approval cannot be checked at GitHub, so nobody could tell a real one from an invented one. Such a repair usually waits less than a day; it can be longer when no version has run long enough or an earlier move is unsettled. Which version is asked for, and whether it ran long enough on our own machines, is decided before, by the program that starts the workflow.

### Over-block and under-block

Over-reach: a run that dies after writing the day has used it up although nothing moved; npm can show a move many minutes late, then the run is red and the day counts all the same. Under-reach: a version with a fault that shows only after more than two hours is still announced.

### Failure modes

The run dies between the day's tag and the write: npm still says the old version, the tag names the new one, and every later move is refused until it is settled. The agent that keeps the releases settles it, from the run's own record: if the step "Move the mark" did not run or npm refused it there, nothing was written, so that one tag is deleted; the first look of the next day asks again, or it is started by hand the same day. If the step ended well, npm is only late, and nothing is to be done. If the record does not say which, it stays as it is and the operator's Chief of Staff agent decides. npm shows the write late: the next day goes on by itself. The record cannot be read: refused. The npm key has ended: the write fails, and it is the case above.

### Self-action

`at most one move a day`: a tag can be created only once; runs wait for each other; a repeated run is refused.

### Class-Closure Declaration

`unbounded-self-action`: guard, a second move on one day is refused, whoever asks (tests/unit/promote-latest.test.ts).

### Signal vs authority

Every check is an exact match on a fact: a number, a date, a hash. No judgement.

### Multi-machine posture

One place for all: the tags in the repository and the mark at npm. Two machines that ask at once get one move.

### Team posture

There is no new permission. Only the release account can start it, on main; the npm key is in one step.

### Rollback cost

Disable the workflow, or take the commit back. A version that was announced stays announced; the way forward is a newer one, never an older one.

### Seen before

- **Searched:** the release workflow, the workflow that withdraws a version, and every program that reads `latest`.
- **Found:** withdrawing has the same shape: by hand, exact version, one npm write.
- **Differs:** that one may run any number of times; this one counts the day.

### Constitutional review

One run on 28 December 2026 over the whole text, script and workflow: eight findings, each answered.
- **Judgment Within Floors** (one a day is absolute): the first draft had an exception for urgent repairs. GitHub cannot check who approved it, so it would have opened for anybody who can start the workflow with an invented number. A person who needs a repair at once can install it by its exact version at any time.
- **Boundaries Come From Governance** (never an older version): agents that update by themselves never install an older version, so moving the mark back would repair none of them. A bad version is withdrawn with the workflow that exists for it, and the way on is a newer one.
- **Judgment Within Floors** (no repeat of a run): a new start is always possible while the day is unused, and it reads everything afresh. A repeat would work with the old answers.
- **Verify the State, Not Its Symbol** (npm unchanged after an hour proves nothing): right, repaired. The run's own record of the writing step decides, not the time.
- **The Person Decides; the Agent Does the Rest**: right, the words were wrong. An agent settles it.
- **No Unbounded Loops** (no growing pause): the reading back ends after 40 looks in ten minutes, one small read each.
- **Verify the State, Not Its Symbol** (a run over midnight): such a run counts for the day it began, so two moves can fall on one date in the rarest case. The price is one more download; counting the other way would let a slow run use up a day it never belonged to.
- **Observability** (nobody measures whether the downloads fall): each move leaves its own dated tag, so the number a day can be read at any time; before, every landing was one. The program that starts the workflow reports when nothing has moved for two days. What a single computer downloads is not ours to watch.

### Second-pass review

**simplestRobustRoute** Outcome: agents that update by themselves load one tried version a day. Failure prevented: up to a hundred downloads of 31 MB. Simpler route: publish less often; it fails because our own machines need every landing within the hour. Guard: the cases for a second move, an unsettled move and an older version.

**Reviewer:** No Security Stalls, who did not write it, read the script, the workflow, the test and the papers on 28 December 2026: CODE PASS on 671abc89, carried to 84c7ffb4. It found that the first plan, four hours and one look a day, would have moved on one of the last four mornings only; two hours and a look every half hour move on each of them. Identity and Security Levels read the publishing right: PASS on the same heads, after the exception for urgent repairs was taken out and the day was fixed before the first read.

### Evidence

- The change: 134 of 134 cases pass in 9 files, joined with main (latestday3G); the one file that needs a Mac: 54 of 54 (latestday3Gr).
- Damaged on purpose, every check switched off: 12 of 16 cases fail (latestday3R).
- `npm audit signatures` on a real published version: 340 packages verified, exit 0. Not yet observed: a real move; the first one is started by hand.
