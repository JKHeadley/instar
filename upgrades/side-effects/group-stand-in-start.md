# Side-Effects Review — Test stand-ins no longer wait for the macOS scan of new files

**Version / slug:** `group-stand-in-start`

**Change class:** no-behaviour-change — tests only: six test files write their stand-in programs through one helper

1. **Harm, and how often:** macOS scans every new executable file at its first start, one at a time for the whole machine, about 0.2 seconds each. On 23 December 2026, on the busy main test machine, a new script needed 0.56 seconds at the median and 2.6 at worst, and 3 of 30 needed more than 2 seconds, which is the limit in some tests. A full check starts about 1,000 new scripts. It is not shown that this queue caused the red check of that day.
2. **Smallest change:** one helper of about 50 lines, used in the six files where most of these starts happen, at one place each in four of them.
3. **Left out:** the other test files; any macOS setting; stand-ins written in Python or Node; tests that check a real script; any change to a time limit or to the product.

## What this composition holds

One member, which is this record. Plain explanation: `upgrades/side-effects/stand-in-start.eli16.md`.

## Summary

Tier 1. `writeStandInScript` writes the test's own text beside the stand-in and makes the stand-in a hard link to one common script, which reads that text. macOS has already scanned the common script, so the start does not wait. No test is removed and no expectation changes.

## Decision points

- **Why a hard link and not a symbolic link or a copy:** a copy is a new file and is scanned. A hard link keeps the path the test uses, so `$0` stays the same.
- **Why not every file:** the six files hold more than half of the starts counted. More follow only if the main test machine shows a gain.
- **Which setting removes it?** None. A revert does.

## Side-effects questions

1. **Over-block:** the helper refuses any first line other than plain sh or bash, with a clear message.
2. **Under-block:** a stand-in that a test copies, moves or reads back would hold the common text. The helper's comment says so; none of the moved places does that.
3. **Level of abstraction:** a test helper beside the others in `tests/helpers`.
4. **Signal vs authority:** none. It decides nothing.
5. **Interactions:** parallel test workers share the common script. It is finished under a private name first, is read-only, and its text is compared at every use.
6. **External surfaces:** none. No installed file changes.
7. **Multi-machine posture:** each machine makes its own common script in its temporary folder. On Linux the helper works the same and saves nothing.
8. **Rollback cost:** revert the commit. One small file per shell line stays in the temporary folder.

## Self-action

unbounded-self-action: closure n/a. No loop, timer or retry.

## Seen before

- **Searched:** `tests/helpers` and the test setup for a shared way to write a stand-in, and the open changes that touch these files.
- **Found:** eight helpers that each write their own; none avoids the scan. Open change #4892 touches one of the six files at another place.

## Tests

`tests/unit/stand-in-script.test.ts`, five new cases: name, arguments, input and exit code by path and through PATH; bash text under bash; one shared file; new text for one stand-in only; refusal of other programs. The six files ran in the old and the new form with the same number of passing cases.

## Second-pass review

**Reviewer:** Echo's session for small failures and big delays, not the author. Its reading is recorded with the hand-over.
