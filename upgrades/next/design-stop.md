# The design document says that a guessed stop no longer ends the work

## What Changed

A plain stop word ends the session at once. A longer message that sounds like a stop interrupts the running step, and the session reads the whole message and decides. Reading the messages before it is a setting that is off until somebody turns it on.

## What to Tell Your User

Nothing changes in use.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The document still said that a message which only sounds like a stop ends the session. That behaviour ended running work by mistake and is repaired. Whoever builds from the document would bring it back. No new case; the behaviour is covered by the cases that landed with it. The document was read against the code by a second session. The document was read against the code by a second session.
