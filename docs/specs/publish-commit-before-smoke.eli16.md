# ELI16 — The release commit reaches main before the ten-minute npm wait

## What this is for

After a change lands on main, a release job publishes the new version to npm. Then it runs a smoke test: it waits until npm shows the new version, installs it into an empty folder, and checks that it starts. Only after that does the job put its "release" commit on main. That commit records the new version number and clears the release notes it used.

The wait for npm is most of the job: a median of about ten minutes out of fourteen, measured on the last ten releases. Meanwhile the next change is going through its full test run, which takes about nineteen minutes. So the release commit usually lands on main while that run is still going. Our test checker already keeps a passed run across a release commit almost every time (one passed run dropped in 78 counted). The cost falls mostly on publishing: a change waiting to be published can have its package voided and a type check repeated when main moves under it. This change is a small repair of that, not a big speed-up.

## What changes

The job now puts its release commit on main right after npm accepts the version and before the smoke test. Nothing else in the job changes. The smoke test still runs, it is still the last step, and if it fails the job still shows red. Before the smoke test runs, the job switches back to the exact released code, so the test uses the released version of its own script, not a newer one from main.

Users see nothing different. They get a new version when npm accepts it, and that happens before the smoke test in both the old order and the new one.

## What if the smoke test fails?

Today, a failure leaves npm with the new version but main without its release commit. The next release then reuses the same release notes under the next number. After this change, main already has the commit when the smoke test fails, so main and npm agree. The red job still tells us the published package failed its check. So the change also removes that old mismatch.

## Safeguards

- A test pins the new order, and two of its four checks fail on the old order.
- Our own release checks count a release as finished only when the whole job succeeds, including the smoke test. They never read the release commit, so an early commit cannot be mistaken for a finished release.
- Undoing it is one revert.

## What you need to decide

Nothing. It changes when the commit reaches main, not when users get a release.
