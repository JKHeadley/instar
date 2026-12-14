# Watchdog checks every agent after a restart (plain-English overview)

**Change class:** correction — corrects: observed: on the first watchdog run after a boot, an agent whose lifeline was up before its server answered left every later agent unchecked for that cycle; handle_bind_fail returned the false verbosity check and set -e ended the run (#4489 made this handler reachable) — surface: `src/templates/scripts/instar-watchdog.sh` handle_bind_fail return status

Every five minutes, a small watchdog program checks each agent on the machine. When an agent's server was not answering yet, as happens just after a restart, the watchdog noted it and then, by mistake, stopped the whole check. Every agent after that one was skipped until the next run. So right after a restart, when nobody is watching, some agents went five minutes longer without a check.

The fix makes the watchdog note the problem and go on to the next agent. A new test runs the watchdog's real check over two agents and fails on the old version.

## Seen before

- **Searched:** the watchdog's earlier fixes.
- **Found:** 2026-12-09, a fix for a different line that also ended the run early.
- **Differs:** that one was where the check was started; this one is where its result is handled.
