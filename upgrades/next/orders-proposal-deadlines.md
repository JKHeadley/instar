<!-- bump: patch -->

## What Changed

An unconfirmed Order keeps its proposed date in Orders. The commitment list, mobile overdue indicator and deadline reminders now wait for confirmation before treating that date as a deadline.

## What to Tell Your User

You can still confirm or dismiss a suggestion in Orders. If you confirm it after the proposed date, it can appear as overdue immediately.

## Summary of New Capabilities

The same rule applies to existing proposals and to copies received from other machines. If a copy contains an invalid Order, the commitment stays visible without an actionable deadline.

## Evidence

The Orders route test follows a proposal through confirmation. The lifecycle test checks that the proposed date remains visible in Orders and that dismissal still works. The reminder and replication tests cover late notices and invalid copies.
