# A restart no longer checks the main version again only because a test needed a second try

## What Changed

A restart no longer tests the main version again at once only because one test had needed a second try.

## What to Tell Your User

Nothing changes for you.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 30 December 2026 a restart started a complete check of a main version that was already green, only because its last run had needed a second try for one test. It took more than half an hour. Without the change four of the new test cases fail: after such a landing, after its release and after such a check of the main version, a restart starts the check at once.
