# The safety check before commands prints no warning of its own: side effects

**Change class:** correction — corrects: observed: the safety check before commands printed a Python warning about its own text, and the record of automatic answers did not count the command as simply passed — surface: dangerous-command-guard.sh

Tier 1. Runtime file: src/core/dangerousCommandAnchor.ts and src/templates/hooks/dangerous-command-guard.sh. Test file: tests/unit/dangerous-command-guard-database-rules.test.ts.

- **Harm removed.** Before an agent runs a command, a safety check reads it. On newer versions of Python the check also printed a warning about one line of its own text. A command that was let through then looked as if the check had something to say about it. Python has announced that a later version will refuse such a line; then that part of the check would not run.
- **Smallest change.** Put one letter (r) in front of one piece of a search pattern, in the two places that hold it. The pattern itself stays the same.
- **Left out on purpose.** What the check refuses and what it lets through stays as it is.
- **Over-block and under-block.** None. The pattern is the same text for Python, so no command is refused that was not refused before.
- **Failure.** Unchanged. The change touches only how one piece of text is written.
- **Does the server wait?** No. Nothing is added that takes time.
- **Layer and authority.** Unchanged. The check decides by the same rules. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer gets the corrected check with its own update, which writes the file anew. Nothing is shared between computers.
- **External surfaces.** None. One unwanted warning is no longer printed.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: After the update, an ordinary push of a branch on a computer with a newer Python is let through without a Python warning.

## Seen before

- **Searched:** the source files for other copies of this pattern, and the guides for a text about Python warnings of this check.
- **Found:** two copies of the pattern and no such text.
- **Difference:** both copies are changed.

## Constitution check

One completed run, 113 standards, one possible point, answered here. Nothing was changed for it.

- **Does an existing installation get the corrected line?** Yes, with its ordinary update. The update writes the safety check anew every time, from src/core/dangerousCommandAnchor.ts, whatever stood there before; no separate step is needed. The new case reads exactly the file which the update writes, and the template beside it. An agent that does not update keeps the old line, which still works and only prints the warning.

## Framework generality

The same check is written for every agent framework that uses it.
