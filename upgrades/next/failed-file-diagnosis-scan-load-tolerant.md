<!-- internal-only -->
# Failed-file diagnosis process-scan test no longer depends on Node start-up time

## What Changed

`tests/unit/localVerify/FailedFileDiagnosisPeerService.test.ts`, "bounds real process scans": the fake `ps` on PATH is now a `/bin/sh` script that `exec`s `/bin/cat` on output written beforehand, instead of a Node script that generated the output itself. Row counts (100,000 and 500,000), the production `execFile` limits (2 s timeout, 8 MiB buffer) and all assertions are unchanged. Test-only.

## Evidence

The 100,000-row case ("retire an absent child") failed with `expected true to be false` at the `busy()` assertion on unrelated PRs #4057 (2026-11-28 21:59Z), #4071 (29 Nov 02:01Z), #4040 (05:29Z) and #4104 (07:49Z), from the Studio Local Verify journal. A busy verifier delayed the Node fake past the 2 s scan timeout, so the scan read as unknown. With the change, the file passed 8 of 8 three times in a row on the Studio.

## What to Tell Your User

None — internal change (no user-facing surface).

## Summary of New Capabilities

None — internal change (no user-facing surface).
