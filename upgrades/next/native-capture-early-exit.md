<!-- bump: patch -->
## What Changed
A same-Mac history capture no longer reads back as empty when the reader finishes before the import starts reading it. The reader's output is now held from the moment it starts, so a busy machine cannot lose it.

## What to Tell Your User
Nothing to do. An import of your history no longer fails as "empty" on a busy machine.

## Summary of New Capabilities
No new capability. A fix to the capture read.

## Evidence
Studio main check of 82943301, 12 Dec 2026: native-capture-receiver failed its first pass with "The downloaded archive is empty" and passed twice in isolation.
