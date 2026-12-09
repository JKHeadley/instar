<!-- bump: minor -->

## What Changed

**One command puts a merged build on every machine of a pool.** `node scripts/development-release.mjs roll <full commit sha> <agent home>`, run on the lead machine, installs the signed candidate build of that commit on every follower first and on the lead last. For each machine it installs through the product's one installer lock, lets the existing gated restart happen, waits up to ten minutes for that machine to answer with exactly the expected version, and stops at the first machine that fails, leaving the machines after it untouched. A build that does not start therefore costs one follower, never the lead.

- The build is the signed candidate on npm. The roll checks its npm provenance once on the lead (this repository's publish workflow, this commit, this run), takes the sha512 of the bytes it checked, and sends that digest with every install call. Each machine downloads the same tarball and its installer refuses bytes that do not match the digest.
- Two routes carry the roll. `POST /updates/apply-development` installs one named build on this machine, or passes the same call once to one named pool machine over the existing credential-guarded peer route. `GET /updates/running-version` reports the version this server process runs, here or on one named pool machine.
- An install whose restart the gate holds back is reported as installed with the reason, and the roll ends with exit code 3 instead of calling the machine failed. Running the same command again skips machines already on the build.
- An older development build is refused on a machine that holds the downgrade floor file.
- During a roll, a follower that is already on a newer development build than the lead waits for the lead instead of being brought back to the lead's older version. The existing two-hour bound on that wait still applies.
- The new install route has the same long time limit as the existing apply route.

**A planned stop no longer counts as a job failure.** When the server begins its own shutdown the scheduler starts no further job, and a script job cut off by that stop is not added to the job's failure streak, raises no failure alert and is not retried. A script that still finishes with a success or a skip in the last seconds before the exit is recorded as that result. The run itself is still recorded: a cut run on the script runner is left open and the next start's check of unfinished runs closes it in the run history as interrupted; a cut run on the older script path is closed in the run history at once. Neither raises the failure streak.

## What to Tell Your User

Updating all of your machines to the same build is now one step that I run from your lead machine. It updates the other machines first and the lead last, checks each one is back and on the right version before it moves on, and stops at the first problem without touching the rest. Also, when I restart on purpose, a job that was cut short by the restart no longer counts toward that job's run of failures and no longer raises a failure alert. The cut run still appears in the job's history as interrupted.

## Summary of New Capabilities

- `node scripts/development-release.mjs roll <sha> <agent home>`: followers first, lead last, stop on the first failure. Exit 0 all machines serving the build, 1 a machine failed, 3 installed with a restart held back.
- `POST /updates/apply-development` and `GET /updates/running-version`, local or for one named pool machine.
- Script jobs cut by a planned server stop keep their failure streak unchanged.

## Evidence

Before the change, on 7 and 8 Dec 2026, the time from a merge to the first machine serving it was 8 h 35 min and 2 h 56 min, and no change reached all four machines in three days; they ran three different builds. A script job cut at shutdown was booked as a failure of the job.

The change adds unit tests for the installer path with a supplied artifact and the installer lock, the downgrade-floor refusal on both sides, the version comparison the roll and the steward share, the follower that is ahead waiting and the one that is behind being repaired, the time-limit entry for the new route, and the argument shape of the `roll` command. It also adds unit tests that start the real roll command against scripted machines (followers first and lead last, stop at the first failed follower, no machine called when the provenance or commit does not match), an integration test file and an end-to-end test file for the two routes (wrong digest refused with the install unchanged, older build refused, installer busy, unknown machine, route alive and bearer required), and two unit tests for the planned stop (a script that fails after the stop does not raise the failure streak, one that succeeds is still booked as success). Not covered by any test: passing an install call on to a live pool machine, a successful install with its restart through the route, and the older script path at a planned stop. None of these tests had been run, and no roll had been run on real machines, when this note was written; the owning session records the first real roll.
