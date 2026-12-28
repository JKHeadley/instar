# Mac vaults keep the existing key when an update is refused

## What Changed

The two Mac vaults update entries in place and check the saved value. They stop when the Mac cannot read an entry.

## What to Tell Your User

No setup is needed. If the Mac refuses access, restore access and try again. Keep any remaining keys if a set is incomplete.

## Summary of New Capabilities

None. This is a correction.

## Evidence

For a refused update the previous entry must remain and the caller must receive an error. The tests also count writes after a failed read. The target is zero. Tests replace the Mac command and cover refusal, a timeout, confirmation errors, an incomplete set, successful replacement and first use.
