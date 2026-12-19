## What Changed

The test line gives a shorter run to pull requests made only of test files and documents. It runs the change's own tests, every test that names a changed file, and a set list of tests that read whole folders. Any other file in the change means the full run as before. A short pass lets the change merge but never counts as a full run, and main still runs in full after landing. The switch is `monitoring.localVerify.shortRunTestsDocs`; it is on unless set to `off`.

## What to Tell Your User

Small changes to tests and documents now get through the test line faster. Every other change is tested exactly as before, and everything is still fully tested once it lands.

## Summary of New Capabilities

- Shorter test runs for pull requests made only of tests and documents, with an off switch.
