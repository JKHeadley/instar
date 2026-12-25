- **Harm:** one rule of the command guard refused 86 commands in 26 sessions on one computer on 2026-12-24 (UTC), and 65 the day before. It means hidden merges, but it also stops plain reads. How many of the 86 were reads is not known, because the log keeps no command text for this rule. Of two real cases of the author on that day, both were reads only.
- **Smallest change:** the exception for plain reads, which exists since 2026-12-22, also accepts quoted arguments, `run list`, `run view`, and `api` with an address under `repos/` and no option that could write. No setting removes the harm short of switching the guard off.
- **Left out on purpose:** every read that names the word merge, for example a list asking for `mergedAt`, stays refused beside a substitution. So does a read written to a file, and `gh api` with any other option. The missing command text in the log also stays.

# Side-Effects Review — Group: the command guard lets more plain GitHub reads pass

**Version / slug:** `group-guard-reads`

**Change class:** correction — corrects: observed: one computer's guard log shows 86 refusals in 26 sessions on 2026-12-24 (UTC) and 65 the day before, all by the rule about a substitution beside a GitHub command — surface: an agent can read pull requests, runs and files on GitHub in one command without being stopped

## Composition

The single member is upgrades/side-effects/guard-reads.md, with its plain record upgrades/side-effects/guard-reads.eli16.md and its release fragment upgrades/next/guard-reads.md.

## Summary of the change

The rule against hidden merges also stopped plain reads. Quoted arguments, run list, run view and api reads under repos/ now count as plain reads. Every writing command stays refused, with one test for each kind. Tier 1, two runtime files with the same text.

## Decision-point inventory

One: is a GitHub command beside a substitution a plain read. It is a fixed rule over a short list of literal words. Anything it does not know is refused.

## What happens in both cases

Before: beside a substitution only `pr list`, `pr view` and `pr checks` with unquoted arguments passed. After: their arguments may be quoted, and `run list`, `run view` and `api repos/...` pass too. For `api` only a filter and the page options are allowed. Without a method and without a field that call can only read. A variable may stand only inside double quotes, where it stays one word. It could name an option, but none of these reading commands has one that writes. Output may be dropped or joined. Every writing command stays refused as before, with one test for each kind.

## 1. Over-block

Reads with other words or options than these are still refused beside a substitution. The agent then runs the substitution as its own command, as today.

## 2. Under-block

The rule reads text. A command that never names gh, for example a script file, was not covered before and is not covered now.

## 3. Level-of-abstraction fit

The rule stands in the guard, where the exception for plain reads already is, in both copies: the one for new agents and the one for updates.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is moved, and no model call is added.

## 5. Interactions

A command that passes this rule goes on to all later checks of the guard, as the older reads already do. A command without a substitution never came to this rule and is treated as before.

## 6. External surfaces

Commands sent to GitHub are the ones the agent wrote. No new kind of write can pass.

## 6b. Operator-surface quality

No operator surface.

## 6c. Delight the user

- Screenshots: no visible change — no screen changes; a command that was stopped now runs

## 7. Multi-machine posture

The same on every machine. Each machine gets the new guard with its update.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A plain read is no longer taken for a hidden merge. The proof on a live server is that the number of these refusals falls after the install.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing new. No registered class names this fault.

## Evidence pointers

tests/unit/dangerous-command-guard-fail-closed.test.ts.

## Seen before

- **Searched:** the history of the guard, its tests, and the open changes.
- **Found:** the rule of 2026-12-15, after a merge word hidden in a substitution had passed; the exception for three plain reads of 2026-12-22; and the fixed key read of 2026-12-24.
- **Differs:** the exception did not know quoted arguments, and it did not know the reads of runs and files.

## Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

**Verdict:** PASS by the owner of the security levels on what the pattern lets through. The tests had run green when it was read.

1. "I see no text that the pattern accepts as a read while the shell executes a different operation."
2. "The three additions may stay: run list and view, the constrained form under repos/ with only jq, paginate and slurp, and a plain variable inside double quotes."

A second reader then found that the pattern could take minutes to refuse a long read with many variables. That is repaired, with a case of its own. The repair changes the time and not what is let through.
