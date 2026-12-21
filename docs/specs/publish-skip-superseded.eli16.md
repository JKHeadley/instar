# ELI16 — A release run that a later landing overtook publishes nothing

## What this is for

Every change that lands on main starts a release run. The runs go one at a time, so a run can wait in line while more changes land behind it. When its turn comes, the run builds whatever main holds at that moment, not the change that started it.

So when a second change lands before the first change's run has started building, the first change's release quietly carries the second change's code too. Users get nothing broken from this: the code and the release notes in that release still agree. But we can no longer prove the release is exactly the change that was reviewed. Our install check then refuses that release, and test machines wait for the next one.

To stop that, we have been holding the next landing after every change with release notes until that change's run has started building. Measured tonight, the hold made a ready change wait twice in twelve landings, once for almost eight minutes.

## What changes

The step that records which commit the run is building now also asks GitHub what lies between the change that started the run and the commit it is about to build.

- **Nothing, or only release commits, lie between.** Nothing changes from today. Release commits are the version bumps the release job makes itself; they start no run of their own.
- **A later change lies between, one that starts its own run.** This run marks itself "superseded" and its publish job is skipped, so it publishes nothing. The later change's own run is still coming. It builds a main that holds both changes, so it publishes both, and what it builds is exactly the change that started it.

If GitHub cannot be asked, the run fails loudly instead of guessing. A failed run publishes nothing, and the next landing's run publishes everything.

## What this means

- A release is never again built from a later change than the one it is for.
- The hold on the next landing is no longer needed. Once this is live, landings never wait for a release run.
- The cost: when two changes land within minutes, the first one reaches users in the second one's release, a few minutes later. This already happens tonight with changes that carry no release notes.

## What it does not change

What a release contains, how its version is chosen, how its notes are gathered, how it is signed and published, and the manual signed-candidate path all stay the same. The publish job's own checkout and push are untouched.

## What else ships with it

Safe Build Updates' release check, a tool outside this repository, gets one new answer for a skipped run: "superseded, nothing published", given only when GitHub's job records prove it. Without that, it would read a skipped run as a failure, so no test machine waits for a release that never comes.

## What you need to decide

Nothing. The workflow file is not on the owner-review list (`.github/CODEOWNERS` leaves `.github/**` out on purpose), and a revert restores today's behaviour exactly.
