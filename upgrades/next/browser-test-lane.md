<!-- bump: patch -->

## What Changed

Test files that start a real Chrome now take turns. Local Verify runs the integration tests as two processes and the end-to-end tests as three, at the same time, and each process gets its own temp folder, so two real-Chrome test files could each start Chrome at once beside the busy unit run. Under that load Chrome missed its deadlines (a CDP call timing out, Chrome failing to start in time, or a page read before it had loaded) and a file that passes alone failed the whole run. A new test helper, tests/setup/browserLane.ts, holds one lock file per machine user while a real-Chrome file runs; the seven real-Chrome files call it, and a new real-Chrome test joins by adding the same two lines.

## What to Tell Your User

Nothing to do. This only changes how the development test runs schedule browser tests, so fewer runs fail for reasons unrelated to the change being tested.

## Summary of New Capabilities

- None for agents; a test-only lock that keeps real-Chrome test files from running at the same time on one machine.

## Evidence

The 8 Dec flaky-file sort found real-Chrome files failing only beside other work and passing alone: tests/integration/chrome-cdp-relogin-browser.test.ts (7 of 7 isolated reruns pass; reds were chrome-launch-timeout and an empty page), tests/integration/passkey-page-classes-fixture.test.ts (cdp-timeout:Target.setAutoAttach; passes alone 4 of 4) and tests/integration/passkey-browser-fixture.test.ts (the same timeout; 2 of 2 isolated reruns pass). Local Verify sets a separate TMPDIR per lane process (src/localVerify/orchestrator.ts), which is why the lock lives in a fixed per-user folder rather than the temp folder. The new unit test checks both sides: a free lane is taken and returned, a live holder makes the next file wait and then hand over, a live holder past the wait fails loudly, a dead holder is taken over, and the lock path stays the same when TMPDIR changes.
