# The command guard lets more plain GitHub reads pass: side effects

**Change class:** correction — corrects: observed: one computer's guard log shows 86 refusals in 26 sessions on 2026-12-24 (UTC) and 65 the day before, all by the rule about a substitution beside a GitHub command — surface: an agent can read pull requests, runs and files on GitHub in one command without being stopped

Tier 1. Two runtime files with the same text, src/commands/init.ts and src/core/PostUpdateMigrator.ts. Test file: tests/unit/dangerous-command-guard-fail-closed.test.ts.

- **Harm removed.** One rule of the command guard refused 86 commands in 26 sessions on one computer on 2026-12-24 (UTC), and 65 the day before. It means hidden merges, but it also stops plain reads. How many of the 86 were reads is not known, because the log keeps no command text for this rule. Of two real cases of the author on that day, both were reads only.
- **Smallest change.** The exception for plain reads, which exists since 2026-12-22, also accepts quoted arguments, `run list`, `run view`, and `api` with an address under `repos/` and no option that could write. No setting removes the harm short of switching the guard off.
- **Left out on purpose.** Every read that names the word merge, for example a list asking for `mergedAt`, stays refused beside a substitution. So does a read written to a file, and `gh api` with any other option. The missing command text in the log also stays.
- **In both cases.** Before: beside a substitution only `pr list`, `pr view` and `pr checks` with unquoted arguments passed. After: their arguments may be quoted, and `run list`, `run view` and `api repos/...` pass too. For `api` only a filter and the page options are allowed. Without a method and without a field that call can only read. A variable may stand only inside double quotes, where it stays one word. It could name an option, but none of these reading commands has one that writes. Output may be dropped or joined. Every writing command stays refused as before, with one test for each kind.
- **Over-block.** Reads with other words or options than these are still refused beside a substitution. The agent then runs the substitution as its own command, as today.
- **Under-block.** The rule reads text. A command that never names gh, for example a script file, was not covered before and is not covered now.
- **Layer and authority.** The rule stands in the guard, where the exception for plain reads already is, in both copies: the one for new agents and the one for updates. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** A command that passes this rule goes on to all later checks of the guard, as the older reads already do. A command without a substitution never came to this rule and is treated as before.
- **Multi-machine posture.** The same on every machine. Each machine gets the new guard with its update.
- **External surfaces.** Commands sent to GitHub are the ones the agent wrote. No new kind of write can pass.
- **Rollback.** Revert the commit. No migration or state repair.

## Constitution check

One run on these records, completed, one possible violation.

- **Signal vs. Authority, a check that only reads text blocks commands.** The blocking rule is not from this change. It has stood in the guard since 2026-12-15, because a merge by a trick cannot be taken back. This change gives it no new power: it only makes the rule block less. What it does not know stays refused, which is the safe side for this one action.

## Seen before

- **Searched:** the history of the guard, its tests, and the open changes.
- **Found:** the rule of 2026-12-15, after a merge word hidden in a substitution had passed; the exception for three plain reads of 2026-12-22; and the fixed key read of 2026-12-24.
- **Differs:** the exception did not know quoted arguments, and it did not know the reads of runs and files.
