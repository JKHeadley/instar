<!-- bump: patch -->
## What Changed
The check that asks the installed Codex program whether it supports running instar's own safety hooks without a trust prompt (it reads `codex --help`) had a fixed 5 second limit. It now uses the same adjustable limit as the Codex version check: still 5 seconds in normal use, but a test file can stretch it with the existing `INSTAR_CODEX_VERSION_PROBE_SCALE` setting. The Codex capability test file now asks for a larger stretch (15 instead of 5), giving its tiny fake Codex programs 30 seconds for the version check and 75 seconds for the help check.

## Why
On the busy shared test machine, these tests failed in two of four main-branch runs on 10 December 2026 (a fake Codex program could not answer within the limit, so the check read it as an older Codex), and each passed when run alone. A red main branch also took re-run time from other work.

## What Stays the Same
In normal use nothing changes: nothing sets the stretch setting, so the help check still gives up after 5 seconds and the version check after 2 seconds. Both still fail closed: a Codex program that does not answer in time is treated as not supporting the newer feature. Tests that check a stuck Codex program still set the stretch to 1 and still expect a quick give-up.

## What to Tell Your User
Nothing needs telling. This is an internal test-reliability fix; nothing changes for the user.

## Summary of New Capabilities
No new capability.

## Evidence
Failure text in the verifier record for main 88f6ca00 and adc2966c: "returns true when --help advertises the flag (codex >=0.133): AssertionError: expected false to be true" at tests/unit/codexCapabilities.test.ts:39, plus "memoizes per binary path" and "codexSupportsGpt61Sol accepts 0.166"; each listed under passed-alone. Tests authored but not run by the author per coordinator direction.
