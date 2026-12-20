# An attachment no longer blocks the next one

<!-- bump: patch -->

## What Changed

The route that serves one exact attachment now closes the file and frees the device's place before it sends a refusal, and closes the file before it sends the last bytes of a download. The limits of one open file per device and four per server do not change.

## What to Tell Your User

Opening or retrying a file in the app right after another one is no longer refused because the agent was still tidying up.

## Summary of New Capabilities

None.

## Evidence

A whole run of main 2ff29bd5 on a rented Linux machine, 2026-12-20: mobile-native-conversations-gaps.test.ts got `attachment-open-busy` where it expected `attachment-open-retry`. The case took 0.19 s, so no time limit was involved.
