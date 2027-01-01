# Pre-commit checks now read large files instead of skipping them

## What Changed

The Rule 3 coverage pre-commit check now reads staged file lists and staged source files up to thirty-two megabytes and stops the commit with an error message if a read fails. The end-to-end pairing pre-commit check now also reads staged file lists up to thirty-two megabytes. The server command entry file now has its Rule 3.1 rationale comment and its registry row, so commits touching it pass the check.

## What to Tell Your User

You do not need to change anything. Nothing about your running agent changes. Automatic checks that guard code changes before release no longer silently skip large source files or long lists of changed files.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change, the planned cases fail on their assertions: checking a staged source file larger than one megabyte, checking a source file behind a list of names larger than one megabyte, and asking for a paired test behind a list of names larger than one megabyte. With the change all three pass. The added unit tests use throwaway git repositories with invented file names: they stage a source file larger than one megabyte containing a flagged fetch call, and stage an index whose list of file names exceeds one megabyte ahead of a flagged source file or an unpaired server file, and check that the finding itself is named. One more case runs the check on the real server command file of the tree and expects it to pass. No case covers an unreadable list, a commit that only deletes files, or the list read during a merge.
