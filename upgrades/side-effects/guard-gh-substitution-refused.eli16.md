# The safety guard no longer misses a merge hidden inside a substitution (plain-English overview)

**Change class:** correction — corrects: observed: on 15 Dec 2026 the merge gate of the dangerous-command guard (both template copies at main cdc9d4bd) allowed a merge word hidden or built inside a substitution after a literal gh pr, for example gh pr $(printf %s%s mer ge) 5 -R o/r --admin, rc 0 when run offline through the full rendered guard with the unit test's fake gh — surface: src/commands/init.ts and src/core/PostUpdateMigrator.ts, the merge-gate python in the dangerous-command-guard template

The safety guard checks that a pull request's tests pass before an agent's command merges it. A command could hide the word merge inside a small piece that the shell works out at run time, and the guard never saw that it was a merge, so it never checked the tests. Now any command that mentions GitHub's tool and also contains one of those run-time pieces is refused outright. This refuses some harmless commands too; the way around is to do the run-time piece in its own command first. One of them is reading a GitHub token inside the command, which the guard's own advice used to recommend; that advice now says to let the tool use its own sign-in, or to pass a vault value privately.

## Seen before


- **Searched:** the guard's merge-gate rules and their tests.
- **Found:** 15 Dec 2026: an older rule that only caught the piece when it came before the tool's name.
- **Differs:** this one does not depend on order.

