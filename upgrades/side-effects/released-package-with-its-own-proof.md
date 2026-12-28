# A released package can be installed before npm lists it: side effects

**Change class:** capability — ladder: not applicable: the release job writes one more signed statement and an install of one exact release can read it before npm lists it, no rollout switch, and a revert takes it away

Tier 1. Runtime file: .github/workflows/publish.yml, scripts/publish-npm-release.sh, scripts/released-package.mjs, src/core/releasedPackage.ts, src/core/AutoUpdater.ts, src/core/UpdateChecker.ts, src/localVerify/lineSteward/lineStewardRoutes.ts, src/localVerify/lineSteward/wiring.ts, src/data/awareness/update-to-a-named-release.md, docs/signed-npm-candidates.md. Test file: tests/unit/released-package.test.ts, tests/unit/release-commit-before-smoke.test.ts, tests/unit/npm-publish-hold-hint.test.ts, tests/unit/release-local-parity.test.ts, tests/unit/AutoUpdater-development-artifact.test.ts, tests/unit/development-artifact-update.test.ts, tests/integration/line-steward-routes.test.ts.

- **Harm removed.** Npm accepts a release and then keeps it invisible: 12 minutes in the middle, up to 55, measured on the releases of 25 and 26 December 2026. During that time a repair that has landed cannot be installed, not even on the machines of its own maker.
- **Smallest change.** The release job packs once and gives the same file to npm, to a short smoke test and to a standing shelf of files, with one signed statement. A machine that is told the source commit of a release takes the file from there, proves it, and installs exactly those bytes.
- **Left out on purpose.** Everybody else, who installs from npm as before; the public smoke test, which stays; the key for npm; and a way back after different bytes were found later: the comparison raises that, and a person decides.
- **Over-block and under-block.** The next release waits for the new last step: at most three minutes, as a rule the time of one signature and two uploads. The shelf keeps the newest 100 versions.
- **Failure.** If signing, uploading or the smoke test of the file fails, the release is out as before and the job shows a warning; the machines install from npm. If the package cannot be packed once, npm gets the folder with the command of before, the release run shows the warning "Release not packed once", and that release has no file on the shelf. If the code host cannot be asked, the machines install from npm. A failed fetch leaves what it loaded in a folder of its own beside the target; one line names it, and the server clears its own.
- **Does the server wait?** Nobody waits longer than before. Main has the release commit as early as today: nothing that waits stands before it.
- **Layer and authority.** No new key and no new right. The job signs with the identity it already uses for npm, and stores files with the right it already has for tags. A machine only reads. Who may start an exact install does not change: only the machine itself. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine fetches and proves the file by itself; no machine takes another one's word. An older version ignores the new field and installs from npm.
- **External surfaces.** The exact install takes one more field, sourceSha, and answers 422 when a proof does not fit. The release job has two new steps. One new command script.
- **Rollback.** Revert the commit. The job lets npm pack the folder again, and machines ignore the field. The shelf only stores files and can stay. The change that takes it out is made from the landed commit itself, right after the landing, because one prepared earlier takes nothing out of a landing that joins several commits into one.
- LIVE: on with the installation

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

## Framework generality

No difference between claude-code, codex-cli and gemini-cli: the install of the server is the same for each.
