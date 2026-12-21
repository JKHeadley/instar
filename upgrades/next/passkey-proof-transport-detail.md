<!-- bump: patch -->

## What Changed

When a passkey sign-in proof fails because the browser itself failed, its result and log now also name the browser's fixed error code (such as a launch timeout) and how far the proof got. Any other error text is recorded only as a fixed category, because it can hold a web address, an account or a key.

## What to Tell Your User

Nothing changes for you.

## Summary of New Capabilities

No new capability. A failed passkey proof says which browser step failed.

## Evidence

Reproduced from the Studio's verify run record of 2026-12-20 for pull request #4872: tests/integration/passkey-cold-proof-fixture.test.ts failed its first case, and the proof's log said only "transport error — unknown (transport:Error)" with zero steps, so which browser step failed was not recorded.

- Before: a browser failure is recorded as its error class only (for example `transport:Error`).
- After: the same failure also records the browser driver's fixed code when the message is exactly one (for example `cdp-timeout:Target.setAutoAttach`), and the stage reached (for example `first-read`). Any other message becomes `cdp-timeout:other-method` or `unlisted`.

Which step failed in #4872's run was not recovered; that run's log no longer holds more than its class.
