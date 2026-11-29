# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The spec-review script that asks an outside model (GPT through Codex, or Gemini) to read a design now loads the newest copy of instar it can find, instead of whichever copy sits first in its search order. A checkout whose build is older than its own package file is skipped with a line that says to rebuild it. When the outside tool fails, the result names the kind of failure from a fixed set of phrases (a refused model and which one, a retired client, a timeout, an exit code) instead of a bare "error", and never copies the tool's own text. If Codex refuses the model, the script tries the other reviewer-grade model once before giving up. A reviewer that refused every usable model, or whose client its vendor retired, is listed as inactive with that reason, and later rounds of the same review skip it; the rule that an outside review is mandatory is unchanged. Two flags were added: `--codex-model sol|astra` and `--run-id`.

## Evidence

Unit: `tests/unit/crossModelReviewer-resolution-outcomes.test.ts` (19 tests). Integration: `tests/integration/cross-model-review-newest-module.test.ts` (11 tests) runs the real script against fixture homes with an older, a stale and a newer checkout beside an installed package. All existing cross-model reviewer suites pass on the branch.

## What to Tell Your User

Design reviews that use an outside model work again on machines where an old build of instar sat beside the installed one, and when one of those reviewers fails the report says what actually went wrong.

## Summary of New Capabilities

The convergence report can now say "codex refused model X on this account" or "gemini client retired by the vendor" instead of "error". A person running a review can pick the Codex model on the command line.
