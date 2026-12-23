# Side-Effects Review — Group: the package leaves out the source maps

**Version / slug:** `group-pack-without-maps`

**Change class:** no-behaviour-change — the package only stops carrying debug files that no installed code reads

1. **Harm:** every install carries 6,898 source map files, 67 MB on disk, that nothing there reads (counted in 1.3.2398).
2. **Smallest change:** one statement in the build script: a release build writes the two ignore rules into the folder with the built code.
3. **Left out:** switching the maps off in tsconfig.json, which belongs to the test harness; the type files, which still ship; any claim about install time.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A release build packs the code and the types without the source maps | pack-without-maps.md | upgrades/side-effects/pack-without-maps.eli16.md |

This group has one member. Its own record holds the full side-effects review; this file names the reviewer, the decision points and the rollback.

## Summary

Tier 1: one statement in `scripts/install-cli-entry.mjs`, one new test file with two tests, one release note. A revert undoes it; nothing is saved.

## Decision points

- **Why inside the built folder:** npm does not apply the repository's own ignore file inside a folder that the package list names.
- **Why release builds only:** a local build stays as it was, because the worktree cleanup keeps a checkout whose built folder holds an unknown file.
- **Which setting removes it?** None. Taking the statement out brings the maps back with the next release.

## Side-effects questions

1. **Over-block:** the rules match only `*.js.map` and `*.d.ts.map` inside the built folder.
2. **Under-block:** the built files still end with a comment that names their map. Node ignores it.
3. **Level of abstraction:** the rule stands where the packing program reads it.
4. **Signal vs authority:** none. It decides nothing about agent behaviour.
5. **Interactions:** the script runs in every build; without the release setting it does what it did before.
6. **External surfaces:** the published package gets smaller. No route, setting or message changes.
7. **Multi-machine posture:** the same package goes to every machine; nothing is stored or shared.
8. **Rollback cost:** revert the commit.

## Self-action

unbounded-self-action: closure n/a. Nothing acts by itself.

## Seen before

- **Searched:** the repository for uses of the map files, the build and publish steps, and the tests that read the built folder.
- **Found:** the root ignore file already names both patterns; the rule never took effect.

## Tests

`tests/unit/install-cli-entry.test.ts`, two cases: a release build leaves the maps out and keeps code and types; a local build writes no ignore file.

## Second-pass review

**Reviewer:** Echo's session for machine stewardship, not the author.
