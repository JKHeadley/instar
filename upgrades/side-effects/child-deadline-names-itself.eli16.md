# A Time Limit That Fires Now Says So

**Change class:** correction — corrects: observed: a child call ended by its own timeout was reported like a real failure, in main-check failures that then passed alone since 12 Dec — surface: an isolated preflight's timed-out ps read and the grok --version probe now say their timeout fired, with no timeout value changed

## What this is

Instar often runs a small helper program, such as the system's process list (`ps`) or a CLI's `--version`, and gives it a few seconds to answer. On a busy machine the helper sometimes takes longer, and the time limit stops it.

Two of those places then reported something that looked like a real fault. Local Verify's preflight said "process group did not exit" when it had only failed to read the process list in time. The Grok version check said "Command failed". In main checks since 12 Dec these showed up as test failures that passed when run alone, and their messages pointed at the wrong cause.

## What changes

- When the preflight's last process-list read was stopped by its own time limit, the result carries groupReadDeadlineKilled, and the error says "process group unknown: its last ps read was ended by its own timeout". A group that really did not exit still says "process group did not exit".
- The Grok version check's warning says "timed out after 5000 ms (killed by SIGTERM)" when its time limit fired. Other failures keep their message.
- No time limit changes. Every decision stays the same: an unknown group still blocks the preflight, and a failed version check is still treated as unverified.

## How to undo it

Revert the change.

## Seen before

- **Searched:** Scaling's list of main-check failures since 12 Dec that passed alone, child-process time limits of 5 s or less in src, and the existing deadlineKilled field.
- **Found:** three failures with these messages on 19 Dec 2026 in two test files, each passing alone when isolated: realExecPreflight twice (first isolated 14:30 PT on main 432c2155 and 15:26 PT on a613b1fc) and grok-build-adapter-policy once (15:27 PT on a613b1fc); these are isolation times, not exact failure times. Local Verify's main exec already names its own deadline with deadlineKilled.
- **Differs:** the same naming now reaches the group read inside realExec and the Grok probe.
