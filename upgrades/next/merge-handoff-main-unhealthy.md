# Explain why a passing change could not merge

<!-- internal-only -->

## What Changed

Local Verify records a distinct refusal when unhealthy main stops a handoff on a verified current base.

## Evidence

The merge-line fixtures cover unhealthy main on both a current and a moved base and verify that neither hands the result to the merger.
