<!-- bump: patch -->
## What Changed
Tests only. The fold-call isolation gate launches the installed Claude CLI about 12 times, one after another, against a local capture server (no real model calls), so the file always took 185 to 191 seconds. The test body moves unchanged into a shared harness, tests/integration/foldCallIsolationGateHarness.ts, and the five inputs are spread over three files: plugins stays in fold-call-isolation-gate.test.ts; hooks and apiKeyHelper go to fold-call-isolation-gate-settings.test.ts; env and claudeMd go to fold-call-isolation-gate-capture.test.ts. The file's final whole-set check (the leaking-inputs list equals what was measured) becomes the same check made per input, inside each input's own test, plus an inventory check that every input is assigned to exactly one file (compile time) and that the leak and unproven lists name only measured inputs.

## What to Tell Your User
Nothing changes for you. Full test runs can finish a little sooner.

## Summary of New Capabilities
None.

## Evidence
Ladder Compass table of the 30 slowest files across 22 Studio full runs on 11 Dec 2026: fold-call-isolation-gate median 188 s, never under 185 s. No wait is shortened and no assertion is dropped; each file gets its own capture server and temporary folder.
