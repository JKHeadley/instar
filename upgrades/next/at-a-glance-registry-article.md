<!-- bump: patch -->
## What Changed
The standards registry has a new article in its Interaction family: "At a Glance — Visuals Lead, Detail Waits for a Tap". It makes the rule that shipped as Design Standard rule `DS-DATA-12` a formal standard. Every page, dashboard, app or card summary an agent makes for a person is held to seven rules: the three-second test, visuals lead, no sentences on the first screen, every visual earns its place, colour is never the only signal, honest by construction, and proof from a non-author's read of a phone screenshot before sending.

The article declares itself a root article. It names the neighbours that were considered and says why none is its parent. It states its enforcement honestly as partial: the rule is a review check, and no machine check tells marks from sentences on an arbitrary page.

The registry's generated hierarchy line is refreshed, the article count in `tests/unit/standards-coverage-ratchet.test.ts` moves from 104 to 105, and the Interaction family carries a fresh review record. `src/scaffold/templates.ts` gains a header comment that names the standards governing it, because the registry now cites that file. No behaviour changes.

## Why
On 10 December 2026 the owner asked for an at-a-glance progress page and was given one that he called a wall of text, and said the fix should be an Instar standard. On 11 December he confirmed that this means an article in the standards registry.

## What to Tell Your User
Nothing new to do. The rule that my summaries lead with pictures of the state, with the detail one tap away, is now part of my written standards and not only a design note.

## Summary of New Capabilities
No new capability. One new standards-registry article, stated as partly enforced.

## Evidence
No test, build or suite was run by the author. The registry's own checks were run on the tree before and after the change: `lint-registry-insertion-placement` (107 to 108 articles), `lint-registry-tree-parentage`, `lint-standard-code-backreference`, `lint-documented-only-countdown`, `lint-single-governing-obligation`, `lint-no-duplicate-definitions` and `generate-standards-hierarchy --check` all report clean. `standards-coverage --check` reports the Interaction review record as current and holds the change, as it does for every new article, until the owner's approving review on the pull request.
