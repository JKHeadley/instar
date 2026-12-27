<!-- bump: patch -->
## What Changed

The log lines handed to an automatic repair session are cleaned with the same maintained list of secret shapes that other stored text goes through. The test of crash recovery now runs the real classes instead of copies.

## What to Tell Your User

If my server keeps crashing and a repair session starts, the log it reads is cleaned with our full list of secret shapes.

## Summary of New Capabilities

None. An existing cleaning step also uses the shared list.

## Evidence

The new test runs sixteen invented shapes of a secret and one harmless line through the real method. See Verification.
