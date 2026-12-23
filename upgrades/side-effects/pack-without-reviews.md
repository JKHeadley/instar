# The package leaves out our review papers: side effects

**Change class:** no-behaviour-change — the package only stops carrying a folder that no installed code reads

Tier 1. Files: upgrades/.npmignore (new, one line), tests/unit/package-completeness.test.ts (one test).

- **Harm removed.** Every install carries 5,047 entries, 43 MB on disk, that nothing there reads (counted in 1.3.2398).
- **Smallest change.** One ignore line in the upgrades folder, and one test for both sides. npm lets an ignore file in a subfolder override the package list; one at the root would not. An exclusion entry in the package list was tried first and dropped: a test helper (tests/helpers/conversation-graph-frozen-dist.mjs) and OriginCertification read each list entry as a plain path.
- **Left out on purpose.** The source maps; any change to the publish steps; any new check; any claim about how fast npm shows a release.
- **Over-block.** Could something needed be missing? The installed code was searched for the folder's name. Three uses remain: the landed-fix recorder matches paths of a commit and reads the text from git at that commit; the pre-commit and pre-push checks read the working copy of the repository; the rollback instructions name the repository's main branch. The template of the same name lies under `skills` and still ships.
- **Under-block.** Other review material outside this folder still ships if it lies in a listed folder.
- **Layer and authority.** This only decides what ships. No decision about agent behaviour. See docs/signal-vs-authority.md.
- **Interactions.** The package list does not change. The upgrade guides and `upgrades/next` still ship.
- **External surfaces.** The published package gets smaller. No route, setting or message changes.
- **Multi-machine posture.** The same package goes to every machine; nothing is stored or shared.
- **Release.** No release note, because no shipped behaviour changes; it goes out with the next release.
- **Rollback.** Revert the commit; the next release carries the folder again. No migration.

## Seen before

- **Searched:** the installed code and scripts for the folder's name, the tests and helpers that read the package list, and the publish workflow.
- **Found:** nothing that asks for these papers in a package.

## Constitution check

One run on this change, completed, one possible violation. It ran before the review moved the line from the package list to the ignore file.

- **Migration Parity.** Do existing installs lose the folder too? Yes, without a step of their own: an update installs the new package in place of the old one, so files that are no longer in it are gone.
