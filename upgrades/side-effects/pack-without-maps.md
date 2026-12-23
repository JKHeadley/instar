# The package leaves out the source maps: side effects

**Change class:** no-behaviour-change — the package only stops carrying debug files that no installed code reads

Tier 1. Files: scripts/install-cli-entry.mjs (one statement), tests/unit/install-cli-entry.test.ts (new, two tests), upgrades/next/pack-without-maps.md (release note).

- **Harm removed.** Every install carries 6,898 source map files, 67 MB on disk, that nothing there reads (counted in 1.3.2398, 22,901 files in all).
- **Smallest change.** A release build writes `dist/.npmignore` with the two rules the root `.npmignore` already has. npm does not apply the root file inside a folder that package.json lists.
- **Left out on purpose.** Switching the maps off in tsconfig.json: that file belongs to the test harness. The type declarations (`.d.ts`), which still ship. Any claim about install time, which is not measured.
- **What is lost.** Does anything installed read the maps? The installed `dist`, `scripts` and `src` were searched for Node's source map switches and libraries: no use. The Studio server's launcher does not switch them on either. Error traces name the built files today and will still do so. Someone who attaches a debugger to an installed agent sees built code instead of being pointed to the original line.
- **Over-block.** The rules match only `*.js.map` and `*.d.ts.map` inside `dist`. Packing a sample with the repository's real ignore files and package list kept all code and types.
- **Under-block.** The built files still end with a comment that names their map. Node ignores it.
- **Layer and authority.** This only decides what ships. No decision about agent behaviour. See docs/signal-vs-authority.md.
- **Interactions.** Only release builds write the file. A local `dist` stays pure build output, because the worktree cleanup (src/monitoring/agentWorktreeGit.ts) keeps a checkout whose `dist` holds an unknown file. The Telegram origin certificate fingerprints the package folder; 1.3.2398 carries no certificate, so nothing is invalidated. A certificate made later must be made from the packed files, not from the build folder.
- **External surfaces.** The published package gets smaller. No route, setting or message changes.
- **Multi-machine posture.** The same package goes to every machine; nothing is stored or shared.
- **Release.** One release note (upgrades/next/pack-without-maps.md), because a script in `scripts/` counts as release-relevant. The landing makes a release commit.
- **Rollback.** Revert the commit; the next release carries the maps again. No migration.

## Seen before

- **Searched:** the repository for uses of the map files, the build and publish steps, and the tests that read `dist`.
- **Found:** the root `.npmignore` already names both patterns under "Source maps (reduces package size)". The intent is old; it never took effect.

## Constitution check

One run on this change, completed, 111 standards, one possible violation.

- **Migration Parity.** Do existing installs lose the maps too? Yes, without a step of their own: the changed script runs when a release is built, not on an installed machine, and an update installs the new package in place of the old one.
