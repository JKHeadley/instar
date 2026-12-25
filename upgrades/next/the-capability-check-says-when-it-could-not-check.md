# The capability check says when it could not check

## What Changed

A scheduled check of what your agent can do reported that nothing had changed even when it could not check at all. It now ends as failed in that case.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Shown on the current code. A real run in which it happened is not counted. A test runs the script against a refusal of the first call, a refusal of the second, an empty answer and an answer without numbers: each time it ends as failed. With a found change it prints the numbers and the names and ends as done; the old script ended as failed there. Without a change it prints the same words as before.
