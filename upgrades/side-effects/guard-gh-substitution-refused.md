# Side-Effects Review — a command with the word gh and any substitution is refused before any early exit

**Version / slug:** `guard-gh-substitution-refused`
**Date:** `2026-12-15`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Jobs and Projects and Identity and Security Levels (non-authors, in parallel)`

**Change class:** correction — corrects: observed: on 15 Dec 2026 the merge gate of the dangerous-command guard (both template copies at main cdc9d4bd) allowed a merge word hidden or built inside a substitution after a literal gh pr, for example gh pr $(printf %s%s mer ge) 5 -R o/r --admin, rc 0 when run offline through the full rendered guard with the unit test's fake gh — surface: src/commands/init.ts and src/core/PostUpdateMigrator.ts, the merge-gate python in the dangerous-command-guard template

## Summary of the change

The merge gate's tokenizer splits a $( ) off as its own command, so a merge word inside one was never seen, and a command with no merge word in its text left the gate early, so a merge word built at run time was never seen either. Now, before heredoc handling and before every early exit, the gate reads the command's whole raw text: if it holds the word gh anywhere and a $( ), <( ), >( ) or backquote anywhere, it is refused. Nothing is split or parsed, so no part can be read apart from another.

## Decision-point inventory

- One new refusal in the merge-gate python, identical in both template copies, ahead of strip_quoted_heredocs.

## 1. Over-block

Intended and accepted by the Chief: any command that mentions gh and uses a substitution is refused, including harmless ones (a substitution in a separate command, a single-quoted $( ) in a comment body, a PR body built with $(cat <<EOF)). The route is to run the substitution in its own command, or write the body to a file and pass it with -F / --body-file, or use git commit -F - with a quoted heredoc. Two existing table rows that allowed a body built inside $( ) now expect refusal. A third, found by the wcg2 screen: GH_TOKEN="$(gh auth token)" before a command is refused too (ruled by the Chief of Staff and Identity and Security Levels: a substitution runs wherever it sits, no exemption); the literal-credential test now expects refusal from the migrated guard, and the standalone template, which has no gh-substitution gate, still passes it. The literal-credential refusal text in all three guard copies (init.ts, PostUpdateMigrator.ts, templates/hooks/dangerous-command-guard.sh) recommended that very form; it now says to let the tool use its own configured sign-in or pass a vault value privately with secret-get.mjs NAME --run -- COMMAND.

## 2. Under-block

A merge run with no literal gh in the command text was out of reach before and still is (the guard's stated limit: a script file or a renamed gh).

## 3. Level-of-abstraction fit

The gate already refuses what it cannot read; this makes the substitution case a whole-text rule instead of a parse.

## 4. Signal vs authority compliance

A hard refusal in a safety guard, by design.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

Runs before the heredoc excision, the comment check, the old substitution rule and the tokenizer; every later refusal is unchanged. The bash shim already runs this python whenever the input contains gh.

## 6. External surfaces

None; no network call is added.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

The refusal names the route: run the substitution in its own command, without gh.

## 7. Multi-machine posture (Cross-Machine Coherence)

Every machine gets it through the normal install of both guard copies.

## 8. Rollback cost

Revert the commit; the installed guards follow on the next update.

## Migration parity

The PostUpdateMigrator copy is changed together with the init copy, so existing agents receive it on update.

## Unverified, stated plainly

Proven offline only: both full guards rendered from this tree with the test's own render code (bundled with esbuild) and 24 commands run through each with the test's fake gh, 48/48 as expected; main's guard on the same harness allowed the hidden-merge forms. Not run against GitHub, no installed guard touched. The unit test file runs in the Turns screen. The revision after wcg2: the staged literal-credential test file ran unmodified under plain node with a small vitest stand-in, 6/6 (both guard copies refuse every credential shape with the new advice text and without the old form; the non-GitHub secret read and partial shapes pass; the migrated guard refuses the gh token read; init.ts carries the new text).

## Seen before


- **Searched:** the merge-gate refusals in both template copies and the fail-closed test table.
- **Found:** 15 Dec 2026: on main cdc9d4bd an older rule refused only when gh appeared after a substitution's start, so a merge word hidden or built inside a substitution passed.
- **Differs:** this one does not depend on order or on reading any boundary.

## Conclusion

A merge hidden in or built by a substitution can no longer pass the merge gate unchecked.

## Second-pass review

**Reviewer:** Jobs and Projects (non-author), 15 Dec 2026: CONCUR on head 681bef26, static. Both templates check the raw argument before heredoc stripping and before the early exits; redirect punctuation can no longer split the evidence; the broader refusal is intentional. Identity and Security Levels (non-author), 15 Dec 2026: CONCUR on head 681bef26, source review and diff check; identical additions, the redirection finding closed, the cases match the ruling. After the wcg2 screen (one RED: the GH_TOKEN="$(gh auth token)" row), Identity and Security Levels and the Chief of Staff ruled: refuse it, move the row to the inline guards' refusal side, fix the advice text in the three guard copies; done in this revision, with the exact row added to the inline-copies table. Jobs and Projects: CONCUR on the advice and test delta. Identity and Security Levels: CONCUR on the added row (coverage for both inline copies).
