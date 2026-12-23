# Terminal text handling

<!-- bump: patch -->

## What Changed

This update corrects how the server prepares messages for a terminal session.

## What to Tell Your User

You can keep sending messages as usual, including emoji and text in different languages. No setting needs to change.

## Summary of New Capabilities

The existing message delivery feature keeps the same controls.

## Evidence

Three local checks failed on the previous version and passed with the correction. One checked the typing requests sent to a simulated terminal. Live delivery has not been verified.
