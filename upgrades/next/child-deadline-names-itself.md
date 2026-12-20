## What Changed

Two places that run a short helper program with a time limit now say when that limit is what stopped it.
- Local Verify's focused preflight checks that a test run left no processes behind. When its process-list read ran out of time, it used to report "process group did not exit". It now reports that the read timed out, so the group's state is unknown rather than proved alive.
- The Grok CLI version check now warns "timed out after 5000 ms" instead of "Command failed" when the CLI does not answer in time.

No time limit changes, and no decision changes.

## What to Tell Your User

Nothing changes for you. When a check gives up because the machine is slow, its message now says so instead of looking like a real fault.

## Summary of New Capabilities

None. One new optional result field, groupReadDeadlineKilled, set only when an isolated command's last group read timed out.
