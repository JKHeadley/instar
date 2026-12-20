# Side-Effects Review — the package test packs the product once, not twice

**Version / slug:** `package-test-reads-modes-from-the-list`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: the package test packs the whole product a second time only to read the mode of one command file, which took 35 of its 38 seconds — surface: where the executable-bit case of that test reads the mode
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: one test file, undone by a revert.

The file starts with a dry run of `npm pack` and keeps the list. One case then packed the product again, to a file, and listed that file to read the mode of `dist/cli.js`.

A dry run builds the same package in memory, and npm's JSON gives each file's mode as read from it. The case now uses the list it already has. If `dist` was missing, the case still builds it first and then takes a new list.

**Evidence:** On the Studio, 2026-12-20, this case took 35.5 of the file's 38.1 s. A small package with files at 644 and 755 gave the same modes from the dry run and from the package file, with npm 10.9.9 and 11.11.0. Ladder Operations repeated this for a declared command file, with the same result.

**Not run yet:** the test file with this change.

## Decision-point inventory

None in the product.

## 1. Over-block

A future npm that reports no mode would fail the case with that message.

## 2. Under-block

Every command file must still be in the package with an execute bit. One check is gone, that a package file appeared on disk: no file is written any more. `standards-registry-asset.test.ts` still packs to a real file.

## 3. Level-of-abstraction fit

The case reads the list its own file already takes.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

The repeat for helper files removed by another test stays for the one dry run. With one packing there is one chance less to meet that race.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change. Every machine that runs the tests gets it from the checkout.

## Self-action

unbounded-self-action: none; none added: test only.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the history of package-completeness.test.ts and every test that runs npm pack
- **Found:** 2026-10-31, #2521, made the packing in this file repeat itself when another test removes a helper file; 2026-12-05, commit 21a4c86f79, reads only npm's own JSON from the list
- **Differs:** both made the packing safer; neither asked whether the second one is needed

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
