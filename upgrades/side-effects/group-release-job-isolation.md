- **Harm:** since 28 December 2026 every release is installed into an empty folder and started once before our own machines may take it early. That is a clean install: it loads the newest fitting version of every dependency. It ran in the background of the one job that also publishes, so three different tasks shared one job and its rights.
- **Smallest change:** the same three steps in three jobs. The first packs and publishes, the second installs and starts the packed file and can only read, the third compares and offers. The file is handed on inside the run, and its sum ties the three together. No new service, no new setting, no new key.
- **Left out on purpose:** what goes to npm, the version numbers, the names of the two files on offer, the content of the signed statement, the order (started first, then signed) and everything a machine checks before it installs.

# Side-Effects Review — Group: release job isolation: starting, publishing and offering a release are three jobs

**Version / slug:** `group-release-job-isolation`

**Change class:** correction — corrects: observed: since 28 December 2026 one job of the release workflow installed and started the packed release beside publishing it — surface: the release workflow and the script of the released package

## Summary of the change

.github/workflows/publish.yml moves the start and the offer out of the publishing job into two jobs of their own, with the rights each one needs. scripts/released-package.mjs waits for the packed file, gives the sum of the started file to the next job, and compares both sums before it signs.

## Composition

The single member is upgrades/side-effects/release-job-isolation.md, with its plain record upgrades/side-effects/release-job-isolation.eli16.md and its release fragment upgrades/next/release-job-isolation.md.

## Decision-point inventory

One exists already: whether a packed release is offered early. It now asks for one thing more, that the file is the one the publishing job packed. A job repeated under a higher attempt offers nothing, because the statement names the attempt that published.

## 1. Over-block

A release whose install takes longer than 70 seconds, or whose third job takes longer than 2 minutes, is not offered early. Machines install it from npm.

## 2. Under-block

None known. The third job signs only when the file has the sum that the publishing job wrote down and the sum that was started.

## 3. Level-of-abstraction fit

Simplest sound route: the workflow itself, because rights are given to a job and not to a step.

## Framework generality

Nothing here depends on the framework: claude-code, codex-cli, gemini-cli and others get the same package.

## 4. Signal and authority

No right is added to anybody. The job that starts the release has fewer rights than before: it reads the repository and the list of files of its own run. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The start of the later smoke test after npm lists the version is unchanged and still follows the publishing job.

## 6. External surfaces

The workflow has two more jobs, "Start the packed release" and "Offer the package to our own machines". The second name was a step before. The script has one new word, wait, and two of its words take other values; only the workflow calls them.

## 7. Multi-machine posture

No machine does anything new. A machine still takes a release only with a valid statement, and otherwise waits for npm.

## 8. Rollback cost

Revert the commit. Releases already on offer stay valid, because the statement and the file names are the same.

## Conclusion

A release is packed, started and offered by three jobs, tied together by the sum of one file, and each has only the rights for its own task. The second job starts beside the release and waits for the packed file, so its install runs while npm takes the file. In 99 clean installs of our versions on an empty machine the install took 16 seconds in the middle and 20 at the longest, the start 2 at the longest; the limits are 70 and 20 seconds. The third job needs a machine of its own, about 6 to 19 seconds in the runs of 29 December 2026, before it signs; its limit is 2 minutes. The file was packed 187 seconds after the start of the release at the latest, in 103 releases; the wait ends after ten minutes. In a trial on 29 December 2026 with a small invented package the third job was through 16 seconds after the publishing job.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The wait asks every ten seconds and ends after ten minutes at the latest, or as soon as the publishing job has ended.

## Evidence pointers

tests/unit/release-commit-before-smoke.test.ts, tests/unit/released-package.test.ts. The second job starts beside the release and waits for the packed file, so its install runs while npm takes the file. In 99 clean installs of our versions on an empty machine the install took 16 seconds in the middle and 20 at the longest, the start 2 at the longest; the limits are 70 and 20 seconds. The third job needs a machine of its own, about 6 to 19 seconds in the runs of 29 December 2026, before it signs; its limit is 2 minutes. The file was packed 187 seconds after the start of the release at the latest, in 103 releases; the wait ends after ten minutes. In a trial on 29 December 2026 with a small invented package the third job was through 16 seconds after the publishing job.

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

## Second-pass review

**Reviewer:** Two other sessions, on 29 December 2026: Identity and Security read the design and then the code, and Safe Build read the whole difference. Neither wrote any of the change, the cases or this record.

**Verdict:** PASS

1. Identity and Security agreed to the two reading rights of the starting job. It asked that the third job names a successful publication and a sum that is not empty, and that the sum leaves the second job only when the start succeeded. Both are in, each with its case.
2. Safe Build confirmed that no reader of a release looks at the place of the old step, only at the publishing job, its attempt, the signed statement and the two file names. It asked for shorter limits, so that everything behind the publishing job ends within about three minutes. They are in.
3. Identity and Security read the two heads again after the limits were changed.
4. The trial of the three jobs with an invented package was read in full by the builder: a good package, one that does not start, and a missing one.
5. What only a real release shows: the time with the real size of the package, the signature and the upload. The first one is watched until a machine can take it.
