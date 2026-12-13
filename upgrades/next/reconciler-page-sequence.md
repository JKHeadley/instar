<!-- bump: patch -->

## What Changed

The Local Verify status loop reads the list of open pull requests from GitHub in pages. It asked GitHub whether more pages followed, but never checked the answer, so if the page sequence came back incomplete it treated the first pages as every open pull request. It now checks that each page except the last says more follow and gives a new position to continue from, and that the last page says it is the end. A sequence that fails any of these checks is treated as a failed read, so the loop waits and tries again, as it already does when GitHub is down. Reads that come back whole behave exactly as before, including an empty list.

## What to Tell Your User

Nothing changes for you. Behind the scenes, the agent no longer mistakes a partly read pull-request list for the whole list.

## Summary of New Capabilities

None. The open pull request read is stricter about incomplete answers.

## Evidence

The query asked for paging details that the code ignored. Unit tests cover missing or malformed paging details, a sequence that stops early, a page after the last one, missing or repeated continue positions, a correct multi-page read and an empty repository.
