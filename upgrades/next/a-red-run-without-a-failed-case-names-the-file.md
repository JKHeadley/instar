# A red run without a failed case names the file

## What Changed

When a test run of the agent is red without a failed test, its result now names the file and the error.

## What to Tell Your User

Nothing changes for you.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A full test run on 27 December 2026 was red with an empty list of failures; the file beside it held the name and the words. The new case gives the runner the same situation: without the change the result names no file, with it the file and the words are there.
