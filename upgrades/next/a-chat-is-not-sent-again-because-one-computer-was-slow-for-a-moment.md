# A chat is not sent again because one computer was slow for a moment

## What Changed

An open chat and the list of names are no longer sent again just because one computer was slow for a moment.

## What to Tell Your User

An open chat no longer loads the same messages again when one of your computers is slow for a moment. New messages come as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On GitHub's Linux: the five test files of these reads, 88 cases, 0 red; 172 files that touch the reads over all computers, 3,355 cases, 0 red and 3 skipped, all three in a voice test that has nothing to do with this change; the fast folder tests, 68 files, 17,907 cases, 0 red. With the new tests on the old program exactly four cases fail, each on its assertion. These runs were made on the main version before; the lines were then carried onto the newer one, where the three files of this change were equal. What is new in the test list of the newer version runs separately.
