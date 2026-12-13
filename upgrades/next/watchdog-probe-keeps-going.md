<!-- bump: patch -->
## What Changed
The machine watchdog no longer stops partway through a run when one agent's port check fails. It runs under strict error handling, and a failed bind probe ended the whole run, so agents checked after that one were never restarted if they were down. The probe's result is now captured without ending the run. Every run also writes a completion line with the number of agents checked, including healthy quiet runs, so a working watchdog no longer looks dead in its log.

## What to Tell Your User
If one of your agents has a port problem, the watchdog still checks and restarts your other agents. Its log now shows every run, healthy ones included.

## Summary of New Capabilities
None. A fix to the existing watchdog.

## Evidence
Seen on two machines on 9 Dec 2026: on the Mini, a port failure for one launcher (Demo-desk, port 4099) ended every 5-minute watchdog run, with no "Watchdog complete" line after it; on the Laptop, the first run after the watchdog was enabled stopped at 12:06 PT on a port failure for another launcher (inspec stall-sampler, port 4046), launchd exit code 2. New test `tests/unit/watchdog-set-e-capture.test.ts` fails if any capture-then-`$?` line returns to the script, and shows the fixed form survives a failing command under `set -e`.
