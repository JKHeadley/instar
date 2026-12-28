- **Harm:** npm accepts a release and then keeps it invisible: 12 minutes in the middle, up to 55, measured on the releases of 25 and 26 December 2026. During that time a repair that has landed cannot be installed, not even on the machines of its own maker.
- **Smallest change:** the release job packs once and gives the same file to npm, to a short smoke test and to a standing shelf of files, with one signed statement. A machine that is told the source commit of a release takes the file from there, proves it, and installs exactly those bytes.
- **Left out on purpose:** everybody else, who installs from npm as before; the public smoke test, which stays; the key for npm; and a way back after different bytes were found later: the comparison raises that, and a person decides.

# Side-Effects Review — Group: a released package can be installed before npm lists it

**Version / slug:** `group-released-package-with-its-own-proof`

**Change class:** capability — ladder: not applicable: the release job writes one more signed statement and an install of one exact release can read it before npm lists it, no rollout switch, and a revert takes it away

## Summary of the change

released-package.mjs packs, tries, signs and offers in the release job, and fetches, proves and compares on a machine. AutoUpdater asks it when a source commit comes with an exact install to a newer version, and gives the file to the existing install, which checks its sum on a private copy. All guards of the exact install stay. Tier 1.

## Composition

The single member is upgrades/side-effects/released-package-with-its-own-proof.md, with its plain record upgrades/side-effects/released-package-with-its-own-proof.eli16.md and its release fragment upgrades/next/released-package-with-its-own-proof.md.

## Decision-point inventory

One: whether a file is this release. The signature and the certificate say who made it; the tag, its parent and the run whose publishing job succeeded say what was expected; the sum says that these are the bytes. All three must agree, before anything is opened.

## 1. Over-block

A run whose publishing job succeeded twice is not clear, and its machines wait for npm. A run that built a later commit than the landing that started it gets no statement, and its machines wait for npm.

## 2. Under-block

Whoever can change the release workflow on main can sign what they like. That is so for npm's own proof too.

## 3. Level-of-abstraction fit

Simplest sound route: the release job, because only its identity can sign for a release; and the one exact install, because all its guards are there.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli: the install of the server is the same for each.

## 4. Signal and authority

No new key and no new right. The job signs with the identity it already uses for npm, and stores files with the right it already has for tags. A machine only reads. Who may start an exact install does not change: only the machine itself. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The job used to let npm pack the folder; npm then writes the source commit into the package by itself. It does not do that for a file, so the job writes it before packing and puts package.json back. Other tools find a version by that field. A release made on a workstation has no such identity and offers nothing.

## 6. External surfaces

The exact install takes one more field, sourceSha, and answers 422 when a proof does not fit. The release job has two new steps. One new command script.

## 7. Multi-machine posture

Each machine fetches and proves the file by itself; no machine takes another one's word. An older version ignores the new field and installs from npm.

## 8. Rollback cost

Revert the commit. The job lets npm pack the folder again, and machines ignore the field. The shelf only stores files and can stay. The change that takes it out is made from the landed commit itself, right after the landing, because one prepared earlier takes nothing out of a landing that joins several commits into one.

## Conclusion

A finished release no longer waits for a shop window: every byte is proven first, and where a proof is missing everything stays as it was. The signed offer has not run yet; the first release after the landing shows it, and its file is compared with npm's before a machine installs one. Read on 26 December 2026 on the certificate of a published release: source commit, trigger, hosted runner, run and attempt are fields of the certificate itself. Without a sign-in the code host answers 60 questions an hour for one address; that was used up during the trial, so the script asks through the signed-in gh tool first.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new timer. The offer is one step of a job that ends; the shelf is cleared by the same step.

## Evidence pointers

tests/unit/released-package.test.ts, tests/unit/release-commit-before-smoke.test.ts, tests/unit/npm-publish-hold-hint.test.ts, tests/unit/release-local-parity.test.ts, tests/unit/AutoUpdater-development-artifact.test.ts, tests/unit/development-artifact-update.test.ts, tests/integration/line-steward-routes.test.ts. Read on 26 December 2026 on the certificate of a published release: source commit, trigger, hosted runner, run and attempt are fields of the certificate itself. Without a sign-in the code host answers 60 questions an hour for one address; that was used up during the trial, so the script asks through the signed-in gh tool first.

## Seen before

- **Searched:** the release job and every script and test that touches it, the signed candidate, the install from a file, the exact install, open and landed changes on these files.
- **Found:** a server can already install a development build from a file with a checked sum. A signed candidate already has its proof checked with the library that npm brings. Ordinary releases had neither.
- **Differs:** the candidate is started by hand and is not an ordinary release, and its proof is npm's own, which can be read only once npm shows the version. The statement here is made by the release job itself and has its own type, so neither can stand in for the other.

## Constitution check

One completed run on the changed record, 113 standards, four possible points, all answered here. The run of 26 December 2026 had two points; their answers still hold and stand at the end.

- **Does a new way to install need its own steps?** It has them. No setting has to be raised, because a machine uses the shelf only when an install names the source commit, and nothing names it on the day of the landing. First one release fills the shelf and its file is compared with npm's. Then one test machine installs with the field. Only after that do the other machines pass it.
- **Why three minutes for the last step?** The next release waits for this step, so it needs an end. The step signs one statement and uploads two files. If the time is up, nothing is lost: the release is already out, the run shows a warning, and the machines install from npm as today. How long it takes is read at the first release and written down.
- **Is the gain measured?** Only the waiting is: 12 minutes in the middle, up to 55, between acceptance and listing. That is what can be saved, not what has been saved. Each release run shows its own times and whether it fell back, by a warning with a name of its own. The first real saving is read at the first install.
- **Who watches the first release?** The agent that built the change, not a person. The record said "a person"; corrected. A person decides only if the two files ever differ.
- **Why refuse a run that published twice?** Such a run made two versions from one commit, and the code host's list does not say which attempt made which. The machine then waits for npm, minutes in most cases; nothing is lost or blocked. Repeating a later job, the case that really happens, is not refused.
- **Is this in proportion, and is there a simpler way?** A second registry would need an account and a key. Taking the file without a proof would be simpler, and would let anybody who can place a file there reach every machine. What stays is one script, two steps in the job and one field. When it is taken out, everything runs as before.

## Second-pass review

**Reviewer:** Ladder Operations and Identity and Security Levels, which did not build the change and read the code. The owner of the installer that will use it read the script and tried its assumptions on real runs.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. Nothing is trusted because the statement says it. What is expected comes from the tag, its parent and the job that published; who signed comes from the certificate.
2. The order holds: signature, certificate, statement, sum, and only then the archive is opened.
3. A check that answers later than expected cannot be passed by. The first version relied on the library throwing at once. Corrected, with a case for it.
4. When a later job is repeated, the code host lists the earlier success again. The first two versions would have refused such a release. Corrected, with a case that lists it the same way.
5. The shelf brings a tag. The first version let it stand wherever main was at that moment, which could have hidden a landing from its own release. It now stands on the release commit. Corrected, with a case for it.
6. Main has the release commit as early as before. One step may follow it: at most three minutes, a warning at worst.
7. A smoke test that hangs stops neither npm nor the commit.
8. Missing means npm as before; a proof that does not fit installs nothing.
9. No new right: the job already writes to the repository and already signs for npm.
10. The script deletes no folder. A download is proven beside the target folder and gets its name only afterwards, so nothing unproven ever lies there. Read again on 27 December 2026, after this was changed.
11. The release commit is looked up by the workflow step and handed to the script, which refuses anything that is not a full commit number; then the step warns and the release goes on. Changed on 28 December 2026 for the rule that scripts do not start git themselves, and read again.
12. A fault while packing no longer ends a release. The first form would have stopped it. Now npm gets the folder as before, with a named warning; only a missing name does that, and a named file that is missing, empty or refused still stops the release. Changed on 28 December 2026, with cases for each way, and read again.

**Left for the first live release:** the signing and storing in the real job, the comparison with the bytes that npm serves, and that npm still shows the source commit. The agent that built it watches it step by step, and the change that takes it out is made from the landed commit within minutes of the landing.
