- **Harm:** Before an agent runs a command, a safety check reads it. On newer versions of Python the check also printed a warning about one line of its own text. A command that was let through then looked as if the check had something to say about it. Python has announced that a later version will refuse such a line; then that part of the check would not run.
- **Smallest change:** Put one letter (r) in front of one piece of a search pattern, in the two places that hold it. The pattern itself stays the same.
- **Left out on purpose:** What the check refuses and what it lets through stays as it is.

# Side-Effects Review — Group: the safety check before commands prints no warning of its own

**Version / slug:** `group-the-command-check-prints-no-warning-of-its-own`

**Change class:** correction — corrects: observed: the safety check before commands printed a Python warning about its own text, and the record of automatic answers did not count the command as simply passed — surface: dangerous-command-guard.sh

## Summary of the change

One piece of the pattern that finds database calls was an ordinary Python string holding a backslash and a w. It is now a raw string, like the piece before it. Both spellings give Python the same text.

## Composition

The single member is upgrades/side-effects/the-command-check-prints-no-warning-of-its-own.md, with its plain record upgrades/side-effects/the-command-check-prints-no-warning-of-its-own.eli16.md and its release fragment upgrades/next/the-command-check-prints-no-warning-of-its-own.md.

## Decision-point inventory

No decision changes. The pattern that finds database calls has the same content before and after.

## 1. Over-block

None. No command is newly refused.

## 2. Under-block

None. No command is newly let through.

## 3. Level-of-abstraction fit

Simplest sound route: The line itself is corrected. Hiding the warning would have left a line that a later Python refuses.

## Framework generality

The same check is written for every agent framework that uses it.

## 4. Signal and authority

Unchanged. The check decides by the same rules. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The installer and the update take the check from the same source file. The template holds its own copy, so both were changed.

## 6. External surfaces

None. One unwanted warning is no longer printed.

## 7. Multi-machine posture

Each computer gets the corrected check with its own update, which writes the file anew. Nothing is shared between computers.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The check says something only when it has something to say about a command. Without the change the new case is planned to fail for both guards it reads, the one an update writes and the template: Python, told to treat warnings as errors, refuses the line. With the change both pass.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts nothing and repeats nothing.

## Evidence pointers

tests/unit/dangerous-command-guard-database-rules.test.ts. Without the change the new case is planned to fail for both guards it reads, the one an update writes and the template: Python, told to treat warnings as errors, refuses the line. With the change both pass.

## Seen before

- **Searched:** the source files for other copies of this pattern, and the guides for a text about Python warnings of this check.
- **Found:** two copies of the pattern and no such text.
- **Difference:** both copies are changed.

## Constitution check

One completed run, 113 standards, one possible point, answered here. Nothing was changed for it.

- **Does an existing installation get the corrected line?** Yes, with its ordinary update. The update writes the safety check anew every time, from src/core/dangerousCommandAnchor.ts, whatever stood there before; no separate step is needed. The new case reads exactly the file which the update writes, and the template beside it. An agent that does not update keeps the old line, which still works and only prints the warning.

## Second-pass review

**Reviewer:** No Security Stalls, another session than the builder.

**Verdict:** PASS on the code, on 1 January 2027 (message e8bcf480).

1. The reviewer compared both places: they differ by the one letter, the pattern stays the same, so no refusal changes.
2. The reviewer wrote out the check as an update installs it and compiled its Python parts, and those of the template, on two versions of Python: no warning. Without the change the line fails.
3. Does the change stop, slow or ask more? No finding.
4. Asked for before the seal: a title of its own for the commit. Done.
5. The test files were not run by the reviewer; the results stand in the evidence.
6. After this verdict only the new test was corrected: it now closes the file it reads and turns warnings into errors inside Python. The source is the one the reviewer read.
