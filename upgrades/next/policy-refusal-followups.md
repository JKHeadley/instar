<!-- bump: patch -->
## What Changed
On a machine whose pairing policy refuses a release, the auto-updater now records the release the install actually refused (the install result carries `refusedVersion`), keeps the refusal reason in its status on later cycles, and reads the policy state only when the pending release is the refused one. The unused `AutoUpdater.getLastInstallRefusal()` is removed.

## What to Tell Your User
Nothing to do. If this machine's agent-network policy holds an update back, you hear about it once, and the status keeps saying why.

## Summary of New Capabilities
None; corrections to the pairing-policy update refusal.

## Evidence
Reviewed lows on #4462 (CMT-3136, CMT-3137). Unit tests cover registry drift, the status reason, the short-circuit, a successful update clearing the record, old, non-string and corrupt state files, an unreadable policy state, and restricted then unrestricted then restricted with no second notice.
