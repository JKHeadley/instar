# Side-Effects Review — Group: the package leaves out our review papers

**Version / slug:** `group-pack-without-reviews`

**Change class:** no-behaviour-change — the package only stops carrying a folder that no installed code reads

1. **Harm:** every install carries 5,047 entries, 43 MB on disk, that nothing there reads (counted in 1.3.2398).
2. **Smallest change:** one ignore line in the upgrades folder, and one test for both sides.
3. **Left out:** the source maps; any change to the publish steps; any new check; any promise about how soon npm shows a release.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The package leaves out the review papers and still ships the upgrade guides | pack-without-reviews.md | upgrades/side-effects/pack-without-reviews.eli16.md |

This group has one member. Its own record holds the full side-effects review; this file names the reviewer, the decision points and the rollback.

## Summary

Tier 1: one new file with one line, and one test. No source file changes. A revert undoes it; nothing is saved.

## Decision points

- **Why an ignore file in the subfolder:** npm lets it override the package list. One at the root would not.
- **Why not an exclusion in the package list:** a test helper reads each list entry as a plain path and would have failed. The reviewer found that.
- **Which setting removes it?** None. Taking the line out brings the papers back with the next release.

## Side-effects questions

1. **Over-block:** no installed code reads the folder; the three remaining uses read the repository.
2. **Under-block:** other review material in a listed folder still ships.
3. **Level of abstraction:** the packing program decides what ships, so the line stands where that program reads it.
4. **Signal vs authority:** none. It decides nothing about agent behaviour.
5. **Interactions:** the package list does not change. The upgrade guides and `upgrades/next` still ship.
6. **External surfaces:** the published package gets smaller. No route, setting or message changes.
7. **Multi-machine posture:** the same package goes to every machine; nothing is stored or shared.
8. **Rollback cost:** revert the commit.

## Self-action

unbounded-self-action: closure n/a. Nothing acts by itself.

## Seen before

- **Searched:** the installed code and scripts for the folder's name, the tests and helpers that read the package list, and the publish workflow.
- **Found:** nothing that asks for these papers in a package.

## Tests

`tests/unit/package-completeness.test.ts`, one new case: the packed list holds the upgrade guides and no file from the folder.

## Second-pass review

**Reviewer:** an independent reader for Echo's session for safe builds and updates, not the author. It refused the first form and passed this one.
