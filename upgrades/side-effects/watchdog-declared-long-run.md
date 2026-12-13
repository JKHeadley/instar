# Side-Effects Review — commands can declare a long run to the session watchdog

**Version / slug:** `watchdog-declared-long-run`
**Date:** `2026-12-10`
**Author:** `Echo Bugs (echo-bugs-codex-sessions-refuse-agent-me)`
**Second-pass reviewer:** `**Reviewer:** Gap Fixes (echo-gap-fixes-go-live), message ef0e84db, 10 Dec 10:50 PT: CONCUR, no named harm. Checked: the only new path is a 'continue' in stuck-child selection, so it can spare a process but never pick a new one; the worst case is a truly hung declared command left for at most min(declared, 6 h), a code constant the command cannot raise, with the session still interruptible by hand; the parser takes only positive integers at a token boundary; inheritance is limited to a direct child started within 5 s of the declaring parent, later children are still judged and siblings still searched; the log lines carry pid and minutes only and the per-pid map is pruned on exit. Note, no hold: a command line that merely mentions the token is also spared up to its bound, harmless and logged. One review round, done.`

## Summary of the change

`src/monitoring/SessionWatchdog.ts` gains a pure helper `declaredLongRunMs(command)` that reads a whitespace-delimited token `INSTAR_LONG_RUN=<minutes>` (start of the line, after whitespace, or after a quote, as in Claude Code's `eval '...'` wrapper) and returns min(declared, `MAX_DECLARED_LONG_RUN_MS` = 6 h), or null for a missing, zero or non-integer value. In the stuck-child selection loop, a child whose own argv declares a long run, or whose parent's argv does and who started within 5 s of that parent (`DECLARED_LONG_RUN_START_SLACK_MS`: the command the env prefix applies to, whose own argv never shows the prefix), is skipped while its elapsed time is within the honoured bound, the same way a sleeping poll loop is skipped: the search continues and its later children are judged. `'declared-long-run'` is added to the `ProtectedWaitEvidence` reason union. One log line per pid on first sighting and one when the bound passes; the per-pid map is pruned like `timedSleepSeenAt`.

Incident: 10 Dec 2026, the test line's screenwatch.sh interrupted at 2 h 28 min (2 h protected-wait bound) and a long `rm` in a disk-cleanup wrapper judged stuck after ~3 min.

## Decision-point inventory

- Stuck-child selection (`checkSession` loop): new skip for a declared command within its bound. Only ever less interrupting, and only until the bound.
- No change to `classifyProtectedWait`, the stuck judge, the hard ceiling, or escalation.

## 1. Over-block

The change can only spare a process, never cause a new interruption. Past its bound a declared command is handled exactly as before, so nothing is interrupted that would not have been interrupted today.

## 2. Under-block

A command that is truly hung but was declared long escapes interruption until its honoured bound, at most 6 h. A careless or wrong declaration therefore delays recovery of that one command by up to 6 h. This is bounded: the cap is fixed in code and cannot be raised by the command; past it the existing rules, the judge and the hard ceiling apply unchanged. It is logged: the first sighting records session, pid, declared and honoured minutes and whether it was capped, and passing the bound is logged too, so a declaration used to dodge the watchdog is visible. It is narrow: the declaration covers only the declaring process and the command it started with (within 5 s); anything started later under it, such as a hung check inside a declared loop, is still judged on its own. Siblings are unaffected because the search continues past the skipped process.

## 3. Level of abstraction

Selection is where the poll-loop skip already lives, and the same placement keeps a declared process from hiding a younger stuck sibling. The parse is a pure exported function, testable alone.

## 4. Signal vs authority

The token is a signal from the command's author about its expected duration. It removes no authority from the watchdog beyond a fixed, capped, logged window; the watchdog keeps full authority after the bound.

## 5. Interactions

- Poll-loop, test-runner and other protected waits are unchanged and still apply past a declared bound (with their own limits).
- `undecidedPids`, exclusions and push waits are checked before the new skip, so their behaviour is unchanged.
- The 5 s start-slack inheritance uses `ps` etime (seconds precision); a declared shell's first command normally starts well within it.

## 6. External surfaces

A new recognised token in command lines and two new log lines. No routes, config or state files. An awareness entry (`src/data/awareness/watchdog-declared-long-run.md`) tells agents about the token.

## 7. Credentials

None read, written or logged. The log lines carry pid and minutes only, not the command text.

## 8. Rollback cost

Revert the commit and restart the server. No state or migration; the per-pid map lives in memory.

## Tests

`tests/unit/watchdog-declared-long-run.test.ts`: parser on valid, capped (6 h), zero/negative/garbage/absent input; selection: a declared shell and its prefixed command are not chosen within the bound; past the bound the shell is chosen as before; a later hung child under a declared shell is judged; each log line once per pid; the entry is pruned when the pid exits.

## Second-pass review

**Reviewer:** Gap Fixes (echo-gap-fixes-go-live), message ef0e84db, 10 Dec 10:50 PT: CONCUR, no named harm. Checked: the only new path is a 'continue' in stuck-child selection, so it can spare a process but never pick a new one; the worst case is a truly hung declared command left for at most min(declared, 6 h), a code constant the command cannot raise, with the session still interruptible by hand; the parser takes only positive integers at a token boundary; inheritance is limited to a direct child started within 5 s of the declaring parent, later children are still judged and siblings still searched; the log lines carry pid and minutes only and the per-pid map is pruned on exit. Note, no hold: a command line that merely mentions the token is also spared up to its bound, harmless and logged. One review round, done.
