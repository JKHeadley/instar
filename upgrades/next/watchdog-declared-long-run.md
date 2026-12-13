<!-- bump: patch -->
## What Changed
A command can now tell the session watchdog it is meant to run long. If its command line carries the token `INSTAR_LONG_RUN=<minutes>` (usually as a prefix, such as `INSTAR_LONG_RUN=240 bash watch.sh`), the watchdog leaves it alone until that many minutes have passed, up to a cap of 6 hours. The command the prefix starts is covered too (the prefix shows only in the wrapping shell's command line). Anything such a command starts later is still judged on its own, so a hung check inside a declared loop is still caught. Past its bound the command is treated exactly as before. The watchdog logs one line when it first sees a declaration (declared and honoured minutes, and whether it was capped) and one line when the bound passes.

## Why
On 10 Dec 2026 the watchdog stopped two ladder commands within one hour: the test line's own watch script, interrupted at 2 h 28 min because every protected wait is capped at 2 h, and a long `rm` in a disk-cleanup wrapper, judged stuck after about 3 minutes because it matched no wait pattern. There was no way for a command to say it was meant to run long.

## What Stays the Same
Commands without the token are handled exactly as before: the same protected waits, the same 2 h bound on them, the same stuck judge and hard ceiling. A zero, negative or non-integer value counts as no declaration.

## What to Tell Your User
Nothing needs telling. Long-running checks and cleanups the agent starts are no longer stopped partway through by mistake.

## Summary of New Capabilities
Commands can declare a long run with `INSTAR_LONG_RUN=<minutes>`, honoured up to 6 hours.

## Evidence
New test `tests/unit/watchdog-declared-long-run.test.ts`: the parser on valid, capped, zero and garbage input; a declared command (and the command its prefix starts) is not chosen as stuck within its bound, is chosen past it, a later hung child under it is still judged, and each log line is written once per pid.
