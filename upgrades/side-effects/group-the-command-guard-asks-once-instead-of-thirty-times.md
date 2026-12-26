- **Harm:** the guard runs before every shell command of an agent. It looked for each dangerous pattern with a search program of its own, one after the other, also when nothing in the command could match. Measured on 26 December 2026 on release 1.3.2679: thirty searches and about 95 to 125 milliseconds of processor time for an ordinary command.
- **Smallest change:** in front of each of the two pattern loops stands one search with all patterns of that loop, with the same flags and the same input. Only when that search cleanly says that nothing matches is the loop skipped. In every other case the loop runs as before.
- **Left out on purpose:** every pattern, every refusal and its words, the refusal log, the two safety levels, the check whether a match is only text, the rules for secrets, database commands, pull requests and deployments.

# Side-Effects Review — Group: the command guard asks once instead of thirty times

**Version / slug:** `group-the-command-guard-asks-once-instead-of-thirty-times`

**Change class:** correction — corrects: observed: on 26 December 2026 the dangerous-command guard started thirty searches one after the other for a command as plain as a greeting and used about 95 to 125 milliseconds of processor time for it — surface: the check that runs before every shell command of an agent

## Summary of the change

A shared helper gives one grep all patterns of a loop as separate -e, with the flags and the input of that loop. It counts as "nothing matches" only when the writing side ended with 0 and grep with 1. Then the list is emptied and the loop has nothing to do. The second list is emptied only if its further check also says no for every pattern.

## Composition

The single member is upgrades/side-effects/the-command-guard-asks-once-instead-of-thirty-times.md, with its plain record upgrades/side-effects/the-command-guard-asks-once-instead-of-thirty-times.eli16.md and its release fragment upgrades/next/the-command-guard-asks-once-instead-of-thirty-times.md.

## Decision-point inventory

None is new. The two loops decide as before; the question in front only decides whether a loop has anything to do.

## 1. Over-block

None is added. The new question can skip a loop, it cannot refuse a command.

## 2. Under-block

The skip rests on grep giving the same answer for many patterns at once as for each one alone. This was compared for every pattern list on invented inputs, 1,400 times with the grep of macOS and 2,192 times with GNU grep 3.12, the one Linux systems use, without a difference. GNU grep was run on a Mac, not on a Linux machine; another grep with a fault there would be a gap. A command that does match gains little or nothing, because the loop then runs as before. The two large test files of the guard consist mostly of such commands: measured on 26 December 2026 they need as much processor time as before (about 106 to 112 seconds before, 111 after, and 112 to 114 before, 112 after). The change is made for the ordinary commands of agents, not for faster tests.

## 3. Level-of-abstraction fit

Simplest sound route: the shared text that all three writers already include, next to the check it stands in front of.

## Framework generality

The guard is one shell script. Every engine that runs it gets the same text.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The database, pull request and deployment rules stand outside the two loops in two writers and are untouched. In the template the four database words are part of the second list and are asked the same way.

## 6. External surfaces

None is new. The refusals and their words are the same.

## 7. Multi-machine posture

Each machine runs its own copy of the guard. The update writes the new text on every machine; until then a machine keeps the old text with the same answers.

## 8. Rollback cost

Revert the commit. The next update writes the old text again. Nothing is stored in a new form.

## Conclusion

The guard gives the same answers and needs clearly less processor time for ordinary commands. After the installation the processor time of the installed guard is measured once more for the same five ordinary commands. It should be at least a quarter lower than before.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or further try is added.

## Evidence pointers

tests/unit/dangerous-command-guard-one-question.test.ts. After the installation the processor time of the installed guard is measured once more for the same five ordinary commands. It should be at least a quarter lower than before.

## Seen before

- **Searched:** the history and the release notes of the guard, its three writers, every test that names it, open pull requests.
- **Found:** three writers carry the two loops: the one for new agents, the one for updates and the setup template. In all three the first loop searches without extended patterns and the second one with them, and only the second has a further check behind the search. No earlier work on the speed was found.
- **Set aside:** running many test cases in one shell. It was tried and saved nothing, because the time goes into the searches and not into starting the shell.
- **Differs:** in the writers for new agents and for updates the patterns stood in the loop itself. They now stand in a list, as in the template, so that the question in front and the loop cannot drift apart.

## Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named one point; it is answered here.

- **Rule 26, Verify the State, Not Its Symbol.** Right about the record it read, which named only one search program. Since then the question in front was compared with the separate searches on GNU grep 3.12 as well, 2,192 times without a difference. The answers of the whole guard were compared too, old text against new, for all three writers: exit code, both outputs and the refusal log. The processor time was measured on the text of each writer before and after. The installed guard is measured once more after the installation; until then the record claims nothing about it.

## Second-pass review

**Reviewer:** echo-no-security-stalls and echo-ladder-operations for the code, echo-identity-and-security-levels for the final difference and the comparison; none of them the author
**Verdict:** PASS on the code

- Both read head 1bfb5ffd on 26 December 2026, in all three writers, and then the difference to head 0048c119. Both PASS on both. The difference is one test case, which had taken searches of another check for those of the loops; no program file changed.
- The first reader checked that the question in front has the flags, patterns and input of its loop, that its two results are read before anything can change them, and that one list feeds both. An own comparison of 432 invented texts gave the same answer each time.
- The second reader tried the new function alone: a broken pattern, a missing search program, a match in the first bytes of a very long text, a match on the last pattern and one on a second line all leave the decision to the loop. An own comparison of 786 texts showed no difference.
- Both asked that the change lands without another change of the same guard beside it.
- The third reader compared the final difference byte for byte and read the comparison and the damage tables. PASS, carried to head 0048c119. GNU grep 3.12 on macOS is accepted for the comparison of the searches; no run on Linux is claimed.
- The third reader noted that the smallest number of patterns in that case does not prove that every pattern is present. The cases in which an invented pattern is added to each list show that the first place of a list is asked.
