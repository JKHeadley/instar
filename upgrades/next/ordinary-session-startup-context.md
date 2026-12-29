# Give ordinary sessions their startup context

## What Changed

Ordinary agents receive their existing session context by default. An explicit false setting continues to disable it.

## What to Tell Your User

Your agent can start with more context about its setup. You need do nothing.

## Summary of New Capabilities

An ordinary agent with an unset session context setting receives the existing startup context.

## Evidence

The injected block grew from 0 to 620 characters for one ordinary test agent with one invented inventory key. This measures the block alone. The combined type check passed. All 15 planned negative-control assertions were observed on the previous base. All 1,352 cases in 49 files passed there. With identical source and test edits on the new base, all 453 cases in the ten-file check passed. Neither green run skipped a case.
