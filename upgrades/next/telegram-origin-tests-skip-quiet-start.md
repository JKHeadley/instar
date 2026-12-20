# Tests of the Telegram sender skip its quiet start

<!-- bump: patch -->

## What Changed

A new Telegram sender waits 1.25 seconds before its first message, so that it cannot overlap the one it replaces. A test-only option can now shorten that wait. The server does not use the option.

## What to Tell Your User

None. Messages are sent exactly as before.

## Summary of New Capabilities

None.

## Evidence

The real runtime was opened six times by hand on the Studio, in turns with and without the pause. With it an opening took 2.3, 1.9 and 1.8 s; without it 0.6, 0.3 and 0.9 s. The first permit was given each time. The eight unit tests of the permit class, one of them new, passed by hand with a stand-in for the test runner.
