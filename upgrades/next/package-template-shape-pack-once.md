<!-- bump: patch -->
## What Changed
Tests only. The package template shape test ran npm pack twice over the whole published package: a dry run to read the file list, then a real pack to extract and migrate from. One real pack now runs once before both cases (with an explicit 120 s limit); its JSON carries the same file list the dry run printed, and the second case extracts that one tarball into its own fresh folder. No assertion changes.

## What to Tell Your User
Nothing changes for you. Full test runs can finish a little sooner.

## Summary of New Capabilities
None.

## Evidence
Studio full runs after 14:32 PT on 11 Dec 2026: PostUpdateMigrator-packageTemplateShape median 66 s. Both cases and all their assertions are unchanged; the build-or-check step moves unchanged into the shared setup.
