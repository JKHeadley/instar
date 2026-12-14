<!-- bump: patch -->
## What Changed
Each machine now keeps its own verified copy of the build it is running. After an update has finished and the server has run healthy on it for 15 minutes, the server copies the install (an APFS clone where it can), checks the copy file by file against the running install, and publishes it as `shadow-install.held-previous-live-<version>`. The copy replaces the machine's older product-made copy only after the new one is checked. It never uses the `shadow-install.previous` name, never writes the live install, and never runs while an update, rollback or restore is in progress. Updates and rollbacks now take a short lock and bump a counter when they switch the install, so a copy made across a switch is never published and an older copy is never retired across a rollback. Each copy carries an owner marker inside it, and a folder whose marker, inode or package does not match the record is kept, never removed. A new read-only route, `GET /updates/held-copy`, shows whether the machine holds a copy and why not if it does not. A copy that keeps failing is tried at most three times per build, never more often after a restart, and then waits for the next install.

## What to Tell Your User
If a machine ever loses its install folder, it can now bring back the exact build it was running, even a test build that cannot be downloaded again. Before this, the boot repair had nothing to restore from on a test build, and the machine could stay down. It costs one copy of the install per machine, which is cheap on most Macs because the copy shares disk blocks with the original. You do not need to do anything.

## Summary of New Capabilities
- Each machine keeps one verified copy of its running build, made and replaced by the machine itself.
- `GET /updates/held-copy` reports whether that copy is held, the last pass, and any skip or conflict reason.
- Turned on by default; `monitoring.heldInServiceCopy.enabled: false` turns it off without a restart.

## Evidence
Main had no code that copies the in-service build: #4435 keeps the copy from before the current build, and the #4428 restore helper reads `held-previous-*` folders that nothing created (the only one is the hand copy SBU made on the Mini on 14 Dec at 07:54). The unit tests build fake installs in temporary folders and cover each condition, a switch away and back during the copy, a rollback at the retirement boundary, mismatched owner markers, hand-made and forged entries, and deaths before and after publish; mutating the generation check or the marker check makes the matching tests fail.
