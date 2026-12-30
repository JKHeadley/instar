# Release job isolation: starting, publishing and offering a release are three jobs: side effects

**Change class:** correction — corrects: observed: since 28 December 2026 one job of the release workflow installed and started the packed release beside publishing it — surface: the release workflow and the script of the released package

Tier 1. Runtime file: .github/workflows/publish.yml, scripts/released-package.mjs. Test file: tests/unit/release-commit-before-smoke.test.ts, tests/unit/released-package.test.ts.

- **Harm removed.** Since 28 December 2026 every release is installed into an empty folder and started once before our own machines may take it early. That is a clean install: it loads the newest fitting version of every dependency. It ran in the background of the one job that also publishes, so three different tasks shared one job and its rights.
- **Smallest change.** The same three steps in three jobs. The first packs and publishes, the second installs and starts the packed file and can only read, the third compares and offers. The file is handed on inside the run, and its sum ties the three together. No new service, no new setting, no new key.
- **Left out on purpose.** What goes to npm, the version numbers, the names of the two files on offer, the content of the signed statement, the order (started first, then signed) and everything a machine checks before it installs.
- **Over-block and under-block.** Over-block: a slow install is stopped after 70 seconds instead of 150, and that version then comes from npm. Under-block: none known; the statement a machine checks is unchanged.
- **Failure.** None of the two new jobs can fail a release. Without a packed file, without a start or without an answer, nothing is offered, a warning stands in the run, and machines take the version from npm.
- **Does the server wait?** The next release waits until the last job of a run ends. The time limits are short for this reason. Publishing itself waits for nothing new except handing on the file, at most one minute.
- **Layer and authority.** No right is added to anybody. The job that starts the release has fewer rights than before: it reads the repository and the list of files of its own run. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No machine does anything new. A machine still takes a release only with a valid statement, and otherwise waits for npm.
- **External surfaces.** The workflow has two more jobs, "Start the packed release" and "Offer the package to our own machines". The second name was a step before. The script has one new word, wait, and two of its words take other values; only the workflow calls them.
- **Rollback.** Revert the commit. Releases already on offer stay valid, because the statement and the file names are the same.
- LIVE: on with the installation.

## Seen before

- **Searched:** the release workflow, the script of the released package, every test that reads one of the two, the readers of a release on a machine, and open pull requests.
- **Found:** machines know a release by the name of the publishing job and by the attempt in which it succeeded. Nothing reads where inside the workflow the offer stands.
- **Reused:** the existing pack, start, statement and store; the way files already go from the desktop build to the release job.
- **Not a repeat:** the planned cases fail without the change.
- **Honest limit:** a real release is the first full run; before it there is a trial of the same three jobs with an invented package.

## Constitution check

One completed run on 29 December 2026 at 08:05 Pacific, 113 standards, three possible points on five time limits, all answered with measured times. None of them asks for another change of the code. Measured were all 103 releases that were packed this way between 28 December 2026 at 14:06 and 29 December 2026 at 20:17 Pacific, and for the clean install the check that installs each version from npm on an empty machine, 99 times.

- **Are 70 seconds, 20 seconds and 2 minutes proven limits (Judgment Within Floors)?** Installing: on an empty machine 16 seconds in the middle and 20 at the longest, so 70 is more than three times the longest. Starting: 2 seconds at the longest, so 20 is ten times that. Offering: from the packed file to the finished offer, with the install, the start and the signature, it took 35 seconds in the middle and 73 at the longest, all on the one busy machine of the publishing job; the third job does only the last part of it and has 2 minutes. With these limits none of the 102 releases that were offered would have been lost. One release was not offered, rightly: a dependency was missing at npm. What happens at a limit is what happens today without an offer: the version is published, a warning stands in the run, and machines take it from npm. The limits are needed because the next release waits until the last job of a run has ended.
- **Can the wait of ten minutes leave a publishing job that still makes progress (Judgment Within Floors)?** The wait follows the progress: it asks for the state of the publishing job itself and ends when the file is there or when that job has ended. The file was packed after 135 seconds in the middle and 187 at the longest, so ten minutes is more than three times the longest. A publishing job that packs later than that would still publish. It loses only its early offer; machines take that version from npm, or the next release, which makes its own offer.
- **Does the question every ten seconds have an end (No Unbounded Loops)?** Yes. There are at most 60 rounds of two questions, 120 in all, and a case proves the end with a service that never answers. At the longest wait that was measured there would have been 19 rounds, 38 questions. GitHub allows 1,000 an hour for one repository. In the busiest hour there were six releases, so even six full waits, 720 questions, stay below it. No harm from them was found, so the pause does not grow; a growing one would only delay the start.

## Framework generality

Nothing here depends on the framework: claude-code, codex-cli, gemini-cli and others get the same package.
