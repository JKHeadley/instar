<!-- bump: patch -->
## What Changed

You can fill missing logins across registered machines once without replacing their existing entries.

## What to Tell Your User

Two computers can have different pieces of the same account setup. The laptop may have the newest sign-in while the desktop has a second entry the laptop needs. Sending the whole account in the usual way could replace the newer sign-in. Skipping the whole account would leave the laptop without the second entry.

You can now ask an updated machine to fill gaps once. It sends the eligible entries to each online registered peer. Each updated peer keeps what it has, even an empty value, and adds only missing entries. If one machine has a single value where the other has a group of values, the receiving machine keeps its own version. A second fill leaves the additions alone.

This manual request can send from a machine in receive-only mode. It leaves automatic sending off. An older receiver rejects the new format. Update the sender first because an older sender can ignore the request option and perform a regular sync instead. Check the result for each machine. A successful delivery does not show that a login works or that the machine is using it. A regular sync from a machine with sending enabled can still replace an old login with a renewed one.

## Summary of New Capabilities

A manual request can send eligible entries even in receive-only mode. It does not enable automatic pushes.

## Evidence

A temporary vault preserved all 371 matching values across two fills.
