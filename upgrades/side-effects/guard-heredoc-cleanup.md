# Side-Effects Review — Cleanup after a heredoc

**Change class:** correction — corrects: observed: a Python heredoc followed by deletion of a scratch folder was flagged as a whole-disk deletion on 3e90b23c — surface: dangerous-command guard hook

## Summary of the change

The scanner records the position after each complete outer heredoc. The fallback that searches raw interpreter input stops at the last such boundary only for one final literal recursive cleanup with absolute path operands. The parsed command still goes through every structural check. All other suffixes retain the original fallback.

## Decision-point inventory

The outer scan records positions after consuming all pending delimiters. Nested substitutions receive no output list. The fallback checks the whole remaining text against a restricted grammar. A failed scan independently retains the full input.

## 1. Over-block

Quoted, expanded and compound cleanup commands can still draw the conservative verdict. Ambiguous syntax stays on the existing refusal path.

## 2. Under-block

The independent read identified that a traversal out of a home could be misclassified. A parent component anywhere in the operand list now keeps the full fallback, with a test for a traversal to a sibling home. A real root, a home or a whole volume remains subject to the structural target check on every operand. A root deletion in interpreter input, including tee input, stays in the raw prefix. Tests cover both sides including malformed input and a second destructive target.

## 3. Level-of-abstraction fit

The existing shell reader already knows where the document ends. It handles quoting, indentation and multiple pending documents. No new delimiter parser is needed.

## 4. Signal vs authority compliance

The correction preserves the existing guard authority. Neither the command under review nor the document body runs during classification.

## 5. Interactions

Init and the always-overwrite hook migrator import the shared anchor. The setup template carries the same bytes. The shared cases run for all three writers. The safety levels, logging and other refusal rules stay in place.

## 6. External surfaces

Only the local verdict changes. No network call, permission change, secret, API or new state is involved.

## 7. Multi-machine posture

Each installation updates its own built-in hook. Mixed versions can disagree on the false refusal until updated.

## 8. Rollback cost

Reverting the shared anchor and template and refreshing the hook restores the conservative false refusal. There is no state migration.

## Seen before

- **Searched:** the guard's heredoc handling and its literal-data rules.
- **Found:** 24 Nov 2026 (#3707): the guard started telling literal command data from executable SQL, the nearest earlier heredoc rule; no earlier report of this false block was found.
- **Differs:** this exempts only the cleanup that follows a heredoc, and the heredoc body is still reviewed as before.

## Conclusion

The change narrows one raw-text fallback while retaining the existing check of every live removal target.

## Second-pass review

**Reviewer:** Guard Review (independent Codex reviewer) concurred after the traversal correction. The reviewer read the diff and confirmed that both copies retain the fallback for parent components and that the sibling-home case is covered.
