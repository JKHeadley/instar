- **Harm:** the package asks for Node 22.13.0 or newer, but the job that builds and publishes it runs on Node 20. Seen on 26 December 2026 in the registry entry of version 1.3.2650: Node 20.20.2, npm 10.8.2. That npm can also publish only with a stored key; the way without one needs npm 11.5.1.
- **Smallest change:** the job `publish` uses Node 24, and one short step stops it in plain words when npm is older than 11.5.1. It stands right behind the setup of Node, before anything is installed.
- **Left out on purpose:** the stored key stays where it is. All other jobs, the signed candidate, the build, the version number, the tags and the release script are unchanged. Taking the key out is a separate change with its own order. It waits for three things: the connection at npm is set up, the ordinary release job and the job for signed candidates have each published over it once, shown by the registry entry of that version, and the security review has agreed.

# Side-Effects Review — Group: the release job runs on a Node version the package supports

**Version / slug:** `group-release-job-on-node-24`

**Change class:** correction — corrects: observed: on 26 December 2026 version 1.3.2650 was built and published with Node 20.20.2 and npm 10.8.2, below the Node 22.13.0 the package itself asks for — surface: the job that builds and publishes an ordinary release

## Summary of the change

.github/workflows/publish.yml: the job `publish` sets up Node 24 instead of 20 and has one new step that compares the version of npm with 11.5.1. A new test reads the workflow as data and runs the text of that step with a stand-in npm.

## Composition

The single member is upgrades/side-effects/release-job-on-node-24.md, with its plain record upgrades/side-effects/release-job-on-node-24.eli16.md and its release fragment upgrades/next/release-job-on-node-24.md.

## Decision-point inventory

One new hard stop in the release job: npm older than 11.5.1. It compares two version numbers and judges nothing else.

## 1. Over-block

A release could be stopped by an npm that is too old for the later way but good enough for the stored key. This is wanted: the job should say so at once and not fail at the end. The hosted runner brings a newer one. The step cannot depend on the way of publishing, because npm chooses that way itself, during the publishing.

## 2. Under-block

The step does not check that npm really has a connection for this package. Without one, the stored key is used, as today.

## 3. Level-of-abstraction fit

Simplest sound route: the workflow, because the version is chosen there. Installing npm separately would be one more download in every release, and Node 24 already brings it.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli. The change is in the release job only.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

For the day a connection for publishing without a key is entered at npm: the entry must allow npm publish directly. When an entry matches, npm uses it in place of the stored key and does not go back to the key in that run. New entries do not allow it by themselves. While no entry exists, this cannot happen. Afterwards the registry shows which way was used: a version sent over the connection names a trusted publisher. The release script and the local release tool are not changed. The local tool uses the Node of the computer it runs on.

## 6. External surfaces

The registry entry of a release will name Node 24 and its npm instead of Node 20. The content of the package is meant to stay the same.

## 7. Multi-machine posture

Nothing is stored or shared between machines. The job runs on a hosted runner.

## 8. Rollback cost

Set `node-version` of the job `publish` back to 20 and take out the new step. No data is affected.

## Conclusion

A small change of one version, with one plain check. It does not remove the stored key and does not claim a release without it. Read and measured on 26 December 2026. The hosted runner's Node 24.22.3 brings npm 11.19.1. On that Node, the installation of the dependencies and all four unit test groups passed on the same kind of runner. better-sqlite3 12.8.0 has a ready part for Node 24 on Linux. In the source of npm 11.19.1 a missing or not matching connection leads back to the stored key, so releases go on as today. The steps of the release job before the publishing were tried once on a Mac on 26 December 2026, on the source of a release that already existed, with Node 20.20.2 (npm 10.8.2) and with Node 24.22.3 (npm 11.19.1): installation, build, the check of the Mac program, the release notes, the version number, the upgrade guide, the full check before publishing and the list of the package. All steps passed on both. Both packages hold the same 11,176 files, and none differs in size. Not shown by this: the publishing itself, the Linux runner, and the signed Mac program, which the real job gets from another job and the trial built unsigned. A first try stopped at the check of the Mac program on both versions alike, because the trial had built it for one chip only.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The first ordinary release after landing is watched. The proof is its registry entry: it must name Node 24 and npm 11.5.1 or newer, and it shows whether a trusted publisher was used. These three values are written into the record of this change with the version and the date; until they stand there, the change counts as not finished.

## Evidence pointers

tests/unit/publish-job-npm-version.test.ts. Read and measured on 26 December 2026. The hosted runner's Node 24.22.3 brings npm 11.19.1. On that Node, the installation of the dependencies and all four unit test groups passed on the same kind of runner. better-sqlite3 12.8.0 has a ready part for Node 24 on Linux. In the source of npm 11.19.1 a missing or not matching connection leads back to the stored key, so releases go on as today. The steps of the release job before the publishing were tried once on a Mac on 26 December 2026, on the source of a release that already existed, with Node 20.20.2 (npm 10.8.2) and with Node 24.22.3 (npm 11.19.1): installation, build, the check of the Mac program, the release notes, the version number, the upgrade guide, the full check before publishing and the list of the package. All steps passed on both. Both packages hold the same 11,176 files, and none differs in size. Not shown by this: the publishing itself, the Linux runner, and the signed Mac program, which the real job gets from another job and the trial built unsigned. A first try stopped at the check of the Mac program on both versions alike, because the trial had built it for one chip only.

## Seen before

- **Searched:** all workflows, the release scripts and every test that reads publish.yml, on main of 26 December 2026.
- **Found:** the job that publishes a signed candidate already runs on Node 24, and main's unit tests run on Node 22 and 24. No earlier change moved the ordinary release job.
- **Not a repeat:** nothing here was tried and taken back before.

## Constitution check

One completed run, 113 standards, three possible points, all answered. The run led to three clearer sentences; no code changed.

- **Judgment Within Floors: npm 11.5.1 is demanded although the stored key works with an older npm.** The floor stays, on purpose. The job sets Node 24, which has brought a newer npm since 24.5.0. An older npm there means that the runner is not the one the job asked for, and then stopping before anything is installed is right. The step cannot make it depend on the way of publishing: npm chooses that way itself, during the publishing. The way back is two small edits in one file.
- **No Deferrals: the stored key is taken out later.** That is a separate change with its own order in the project's record, not an open end of this one. It cannot come sooner: without a connection at npm, a release without the key would fail. The paper now names the three things it waits for.
- **Observation Needs Structure: "the first release is watched" named no proof.** It does now: the registry entry of that release, with its Node version, its npm version and whether a trusted publisher was used. The three values go into the record of this change.

## Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change. It read the difference, the tests and the plan on 26 December 2026. No Security Stalls reads the package before it is accepted.

**Verdict:** PASS on the scope and the tests, on two conditions: the test runs are green, and the steps before publishing have been tried once on Node 24. Both are met: the runs and the trial stand under the measurements.

1. The stored key stays with the release step, and only there. Taking it out is a later change of its own.
2. The two ways of publishing are not mixed up: for each released version the registry shows which one was used. Nothing is concluded from one environment about the other.
3. Nothing is published as a trial.
