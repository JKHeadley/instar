# Measuring Starts During a Merge

**Change class:** correction — corrects: observed: five lost verification attempts lacked a shared identity linking each start to an active merge and its eventual result — surface: Local Verify diagnostics

## What this is

Local Verify records when another check starts while a merge is underway, so operators can investigate repeated work.

## What changes

The coordinator records a merge attempt and its result. For the first 45 seconds it also records ordinary local starts and peer reservations that could overlap that merge. A verified main revision takes precedence over pull request metadata. Missing or conflicting metadata stays visible for later investigation.

## Why it matters

On December 19, one change needed six attempts. The start times alone could not show which merges were ready to land when each check began.

## How to undo it

Revert this diagnostic change and install matching verifier builds. Existing log rows can remain until ordinary rotation.

## Seen before

- **Searched:** The local verification audit and merge watcher on the original base.
- **Found:** On 2026-12-19 the logs recorded verification starts and merge attempts separately.
- **Differs:** The coordinator now links them by writer and attempt with a fixed deadline.

## What to decide

There are no new settings, guide sections or operator actions. The existing local log receives the observations after installation.
