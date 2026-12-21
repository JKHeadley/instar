# Give the verifier its own copy of the TypeScript parser

**Change class:** correction — corrects: observed: the paired verifier could not check four changed test files before installation on 2026-12-20 — surface: src/localVerify/orchestrator.ts

## What this is

Before checking two changes together, the verifier reads the tests to see if any disappeared or were marked to skip. It does this before running anything supplied by either change.

## What changes

The verifier brings the tool it needs to read those tests. It checks the tool's location and version before loading it. A missing or unexpected copy leaves the existing review rules in force. Ordinary checks still prefer the version installed with the change.

## How to undo it

Revert the repair and reinstall the previous verifier on all participants together.

## Seen before

- **Searched:** We checked how ordinary and paired runs find TypeScript.
- **Found:** Ordinary checks can use the copy installed during a run. All three machines lacked a copy at the earlier step.
- **Differs:** The new copy travels with the verifier and has a fixed version.

## What to decide

Verify the installed copy on each machine before scheduling paired work. This change does not turn paired work on.
