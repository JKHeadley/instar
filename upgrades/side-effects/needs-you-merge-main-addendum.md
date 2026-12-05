# Side-Effects Review — addendum: merging main into PR 4178 (Needs-you owner source adapters)

Addendum to `needs-you-owner-core-filter.md`, `needs-you-adapter-c.md` and `needs-you-grace.md`. Written 2 December 2026 by the Needs-you finishing session. It covers the five edits the merge of main (71a38204) into this branch (bdfc0278) adds beyond conflict text. They were needed because main #3887 (merged 1 December) changed the same composer this PR replaces.

## Summary of the change

Main #3887 decided that a pool sign-in repair episode describes operations, not an authenticated request to this owner. It marks every console accounts row `ownerAction: false` and hides those rows from the owner view. This PR had replaced that composer block with its provider, and adapter (c) kept phone and lost-login sign-ins shown as today. The merge keeps main's rule and carries it into the PR's structure:

1. `src/server/needsRoutes.ts`: `accounts` joins `AGENT_WORK_FLAG_SOURCES`, the composer floor that runs before any provider. A `flaggedAgentWork(source, row)` helper is used by `classify`.
2. `src/server/needsRoutes.ts`: the floor also applies to a failed source's grace copy. On schema 2, a flagged grace row is diverted instead of being kept as today. On schema 1, the flagged rows of a failed floor source are added to the `hidden` exclusion set (keyed `<source>#<index>`, the same keys `surfacedNeeds` uses). Before this, a flagged row such as a backup warning or a sign-in repair reappeared to the owner for the grace window whenever its source read failed.
3. `tests/unit/needs-adapter-c.test.ts`: the composer-level adapter (c) tests are rewritten for main's rule. A scenario table covers the gate-off list (rows shown with their links) and schemas 1 and 2 (hidden, counted in `divertedCount`). A grace test runs on both schemas. The direct candidate tests are kept.
4. `src/server/ownerNeedsSources.ts`: the provider's accounts case gains the same `ownerAction === false` check, as a second guard (it also covers a caller that reaches the provider without the composer floor).
5. `tests/e2e/app-approval-disclosure-alive.test.ts`: main's end-to-end check that the Mini sign-in repairs stay off the owner's list is restored on both contracts.

## What could break

- **An owner-only sign-in step is no longer on the list.** A phone confirmation or a lost login that agents cannot repair no longer reaches Needs-you once the gate is on. This is main #3887's decision, now applied consistently. Justin's 24 November rule supports it ("This is something the agent should handle and not bother the user with"). Such a step needs its own route through Machine Stewardship, which was told on 2 December. Adapter (c) stays built and tested directly. Restoring it means removing two guards (the `accounts` floor entry in `needsRoutes.ts` and the provider's accounts check in `ownerNeedsSources.ts`), changing one console line (main's `ownerAction: false` in `needs-model.js`), and bringing back the earlier composer-level adapter (c) tests.
- **A grace-window row is hidden.** Only rows that their own source flagged `ownerAction: false` on the last good read are hidden. Real asks, unflagged rows and every other source keep their grace copy exactly as before. The source is still named in `couldNotCheck`, so the list never reads as complete.
- **Gate off:** nothing changes. Every edit is inside the owner-admission path, which runs only when `needsYou.ownerAdmission.enabled` is on.

## Signal vs authority

The floor reads one stored fact on the row, the `ownerAction` flag that the row's own source wrote. It is not a judgment about meaning, and it only removes rows from a display. It never approves, refuses or acts. An unknown value (anything but an explicit `false`) keeps the row.

## Multi-machine posture

Unchanged from the core filter. Each serving machine applies the floor to the rows it composes, and pooled rows carry their source's flag.

## Rollback

To undo only the grace-copy hiding while keeping main's sign-in rule, revert just the schema 2 grace branch and the schema 1 grace loop. Reverting also the `accounts` floor entry and the provider's accounts check brings the sign-in rows back: in the merged code, main's `ownerAction: false` flag in `needs-model.js` hides accounts rows only through those two guards. With phone admission still held, most would return as today's rows with their link, and a repair still driving the browser would stay hidden. Or turn `needsYou.ownerAdmission.enabled` off, which restores today's list everywhere at once. There is no data migration and no stored state.

## Evidence

- An independent fresh reviewer at first did not concur on tree 32c11372: the floor was missing accounts, the adapter tests contradicted main, and main's e2e check had been lost. After the fixes it concurred on tree c5c00df7. One low-severity known gap remains, stated in the PR body: a Project Momentum facet check keeps a wait card open, but the question action reads no current wait during it.
- M5 run, 2 December 17:46 on tree c5c00df7: tsc clean. 9 unit files, 286 passed. Integration (subscription-relogin-routes), 16 passed. E2E (needs-read-alive, app-approval-disclosure-alive), 4 passed.
