# Upgrade Guide — vNEXT

<!-- bump: patch -->
<!-- internal-only -->

## What Changed

A push release run builds from main, and release runs queue one at a time, so a run could build a later landing's code under an earlier landing's run. The release workflow's "Pin the release source" step now marks a push run superseded when GitHub shows, at that moment, an unfinished push run of the same workflow for a later commit that does not carry `[skip ci]`. The publish job is then skipped. The later run publishes both landings, built from its own commit. When only release commits lie in between, or nothing does, nothing changes. If GitHub cannot be read, the run fails instead of guessing.

## Evidence

Run 50629337259 was created for ca043ce8 and checked out 085b56fc, a commit that landed after it, 12 minutes later. A unit test runs the step's script with stub `git` and `gh`: a later landing with an unfinished run gives superseded; no run, a finished or failed run, only release commits, a diverged main, an equal checkout or a manual dispatch give not superseded; a failed read fails the step. Two cases run the workflow's own jq filters against GitHub-shaped JSON. The same step text, run against real GitHub, gives the expected answer on tonight's commits.
