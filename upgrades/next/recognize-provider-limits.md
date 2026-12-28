# Keep requests available after unrelated billing errors

## What Changed

A missing billing page no longer pauses the next request. A typed usage limit from Pi now pauses requests for that login.

## What to Tell Your User

You do not need to change your settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Compare the returned error and whether the next request reaches the simulated provider. The shared provider test checks the next call after a simulated error. No provider examined currently passes a numeric HTTP status to this check. Those cases are precautions.
