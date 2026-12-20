# Side-Effects Review — the constitution tarball test packs a small folder

**Version / slug:** `registry-tarball-small-folder`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** capability — ladder: not applicable: no config flag, one test packs a small folder with the real packing list and no source file changes
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: one test file, undone by a revert.

One case makes a real tarball to prove that the constitution ships. It packed the whole product, more than 9,700 files, to look at seven of them. It now packs a temporary folder that holds the real `dist/data`, the real `package.json` and the real ignore files. The case still checks the same seven members and the same bytes.

A folder that cannot stand for the product is refused: `dist` or `dist/data` being a link, or a package script that runs around `npm pack`. npm leaves links out, so a copy would ship files that the product omits. The reviewer showed that case with a real pack. A new case covers it.

**Measured:** In eight saved screens the case that packs the whole product took 13 to 49 of its file's 19 to 92 seconds. In a trial outside the suite, the small folder packed in about half a second.

**Trial:** The trial also packed three broken folders: one whose packing list excludes the constitution, one whose list lacks `dist`, and one without the guard index. Each time exactly the expected files were missing from the tarball.

**Not run yet:** the test file with this change.

## Decision-point inventory

None in the product.

## 1. Over-block

None.

## 2. Under-block

- **Links and package scripts** would make the small folder differ from the product. Either one now fails the case with a message that says so.
- **A build step that cleans `dist/data`** is still caught: the folder is copied from the built program.
- **The packing list and the ignore files** at the package root and in `dist` are the real ones. An ignore file inside `dist/data` is copied with the folder.
- **Interference from other packed files** is not covered. npm decides file by file, so none is expected.
- **The `prepare` script** is left out of the staged `package.json`. It only installs the commit hooks. Other lifecycle scripts do not run in this case any more; the publish path has its own check in this file.

## 3. Level-of-abstraction fit

The question is whether the packing list lets seven files through, and that is what the case packs.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

The case no longer reads `dist/native`, where other tests create and delete helpers. `package-completeness.test.ts` still lists the files of the whole product.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change. Every machine that runs the tests gets it from the checkout.

## Self-action

unbounded-self-action: none; no new controller, loop or timer.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the history of standards-registry-asset.test.ts and every test that runs npm pack
- **Found:** 2026-11-25, two batches of test speed fixes that touched this file
- **Differs:** both kept packing the whole product; this one packs only the folder the case is about

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
