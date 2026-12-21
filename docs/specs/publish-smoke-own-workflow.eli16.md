# ELI16 — A release no longer waits for the previous release's last test

## What this is for

After a change lands on main, a release job publishes the new version to npm and puts a "release" commit on main. Its last step is a smoke test: it waits until npm shows the new version, installs it into an empty folder, and checks that it starts. That wait is a median of about ten minutes and can last 45.

Release jobs go one at a time, on purpose, so that two of them never pick the same version number. But a job counts as running until its last step ends. So when a second change lands during the smoke test, its release cannot begin until the first one's test is over. On 21 December two releases waited 16 and 17 minutes this way, and one waited almost 27 minutes behind a smoke test that failed. The more changes land in a day, the more often this happens.

## What changes

The smoke test moves to its own workflow. The release job publishes, puts its release commit on main, starts the smoke test, and ends. The next release can begin at once. The smoke test then runs beside it.

The test itself is the same script, with the same waiting time, and it still uses the released version of that script. Users see nothing different: they get a version when npm accepts it, which happens before the smoke test, as before.

## What if the smoke test fails?

Its own run turns red, named after the version, for example "Smoke test 1.3.2321". The release run before it stays green, because the release itself worked. If the smoke test cannot even be started, after three tries the release run turns red and says how to start it by hand.

That is the one thing to know: a green release run no longer proves that the smoke test passed. The session that installs releases on our machines used that, so it now checks the smoke test's own run as well before it installs anything.

## Safeguards

- Tests pin that no job in the one-at-a-time workflow runs the smoke test, and that the version is handed over only after the release commit is on main.
- Tests run the real text of the new steps with a stand-in for GitHub's tool: one start, a retry, and a red run after three failures.
- The new workflow can only read. It has no npm password and cannot publish.
- Undoing it is one revert.

## What you need to decide

Nothing.
