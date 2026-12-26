# The release job runs on a Node version the package supports: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 version 1.3.2650 was built and published with Node 20.20.2 and npm 10.8.2, below the Node 22.13.0 the package itself asks for — surface: the job that builds and publishes an ordinary release

Tier 1. Runtime file: .github/workflows/publish.yml. Test file: tests/unit/publish-job-npm-version.test.ts.

- **Harm removed.** The package asks for Node 22.13.0 or newer, but the job that builds and publishes it runs on Node 20. Seen on 26 December 2026 in the registry entry of version 1.3.2650: Node 20.20.2, npm 10.8.2. That npm can also publish only with a stored key; the way without one needs npm 11.5.1.
- **Smallest change.** The job `publish` uses Node 24, and one short step stops it in plain words when npm is older than 11.5.1. It stands right behind the setup of Node, before anything is installed.
- **Left out on purpose.** The stored key stays where it is. All other jobs, the signed candidate, the build, the version number, the tags and the release script are unchanged. Taking the key out is a separate change with its own order. It waits for three things: the connection at npm is set up, the ordinary release job and the job for signed candidates have each published over it once, shown by the registry entry of that version, and the security review has agreed.
- **Over-block and under-block.** The new step stops a release when npm is older than 11.5.1. Node 24 brings a newer one since 24.5.0, so this should not happen on the hosted runner.
- **Failure.** If a step fails on Node 24, the job stops before the release step or in it. No tag and no release commit is made before the release step has succeeded.
- **Does the server wait?** No server is involved.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Nothing is stored or shared between machines. The job runs on a hosted runner.
- **External surfaces.** The registry entry of a release will name Node 24 and its npm instead of Node 20. The content of the package is meant to stay the same.
- **Rollback.** Set `node-version` of the job `publish` back to 20 and take out the new step. No data is affected.

## Seen before

- **Searched:** all workflows, the release scripts and every test that reads publish.yml, on main of 26 December 2026.
- **Found:** the job that publishes a signed candidate already runs on Node 24, and main's unit tests run on Node 22 and 24. No earlier change moved the ordinary release job.
- **Not a repeat:** nothing here was tried and taken back before.

## Constitution check

One completed run, 113 standards, three possible points, all answered. The run led to three clearer sentences; no code changed.

- **Judgment Within Floors: npm 11.5.1 is demanded although the stored key works with an older npm.** The floor stays, on purpose. The job sets Node 24, which has brought a newer npm since 24.5.0. An older npm there means that the runner is not the one the job asked for, and then stopping before anything is installed is right. The step cannot make it depend on the way of publishing: npm chooses that way itself, during the publishing. The way back is two small edits in one file.
- **No Deferrals: the stored key is taken out later.** That is a separate change with its own order in the project's record, not an open end of this one. It cannot come sooner: without a connection at npm, a release without the key would fail. The paper now names the three things it waits for.
- **Observation Needs Structure: "the first release is watched" named no proof.** It does now: the registry entry of that release, with its Node version, its npm version and whether a trusted publisher was used. The three values go into the record of this change.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli. The change is in the release job only.
