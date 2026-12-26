# The command guard asks once instead of thirty times: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 the dangerous-command guard started thirty searches one after the other for a command as plain as a greeting and used about 95 to 125 milliseconds of processor time for it — surface: the check that runs before every shell command of an agent

Tier 1. Runtime file: src/core/dangerousCommandAnchor.ts, src/commands/init.ts, src/core/PostUpdateMigrator.ts, src/templates/hooks/dangerous-command-guard.sh. Test file: tests/unit/dangerous-command-guard-one-question.test.ts.

- **Harm removed.** The guard runs before every shell command of an agent. It looked for each dangerous pattern with a search program of its own, one after the other, also when nothing in the command could match. Measured on 26 December 2026 on release 1.3.2679: thirty searches and about 95 to 125 milliseconds of processor time for an ordinary command.
- **Smallest change.** In front of each of the two pattern loops stands one search with all patterns of that loop, with the same flags and the same input. Only when that search cleanly says that nothing matches is the loop skipped. In every other case the loop runs as before.
- **Left out on purpose.** Every pattern, every refusal and its words, the refusal log, the two safety levels, the check whether a match is only text, the rules for secrets, database commands, pull requests and deployments.
- **Over-block and under-block.** Over-block: none is added; the question in front can only skip a loop, never refuse. Under-block: a command would slip through only if the search with all patterns said "nothing" where a single search says "found".
- **Failure.** If the search is missing, ends with an error, or its input could not be written, the loop runs as before.
- **Does the server wait?** No new wait. The guard ends earlier on ordinary commands.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine runs its own copy of the guard. The update writes the new text on every machine; until then a machine keeps the old text with the same answers.
- **External surfaces.** None is new. The refusals and their words are the same.
- **Rollback.** Revert the commit. The next update writes the old text again. Nothing is stored in a new form.

## Seen before

- **Searched:** the history and the release notes of the guard, its three writers, every test that names it, open pull requests.
- **Found:** three writers carry the two loops: the one for new agents, the one for updates and the setup template. In all three the first loop searches without extended patterns and the second one with them, and only the second has a further check behind the search. No earlier work on the speed was found.
- **Set aside:** running many test cases in one shell. It was tried and saved nothing, because the time goes into the searches and not into starting the shell.
- **Differs:** in the writers for new agents and for updates the patterns stood in the loop itself. They now stand in a list, as in the template, so that the question in front and the loop cannot drift apart.

## Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named one point; it is answered here.

- **Rule 26, Verify the State, Not Its Symbol.** Right about the record it read, which named only one search program. Since then the question in front was compared with the separate searches on GNU grep 3.12 as well, 2,192 times without a difference. The answers of the whole guard were compared too, old text against new, for all three writers: exit code, both outputs and the refusal log. The processor time was measured on the text of each writer before and after. The installed guard is measured once more after the installation; until then the record claims nothing about it.

## Framework generality

The guard is one shell script. Every engine that runs it gets the same text.
