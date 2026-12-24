# The passkey proof names the browser call that failed in its clean-up

## What Changed

After a passkey check, a failed clean-up is reported with the browser call that failed, not only as "error". Only fixed words are used.

## What to Tell Your User

Nothing to do. If a passkey check could not clean up, its report says at which step.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 24 December 2026 the passkey proof test missed twice in the clean-up, and the result named no call. The four new cases fail on the old source.
