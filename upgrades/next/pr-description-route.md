<!-- bump: minor -->

## What Changed

Pull request descriptions longer than the 2,500-character approval card used to get no card at all through the GitHub connector (`too-large`). That left raw `gh` edits, which nothing checks, as the only practical way to change them. Three parts are added, and every part ships switched off:

- **A complete description-edit card** (`trustJourney.prDescriptionCard`). A long `github_update_pull_request` call that changes only the body gets one Face ID card in the Instar app showing every changed character, with control and invisible characters made visible. The approval is bound to the exact old and new text. If the description changes after approval, the approval is cancelled and a fresh card is made. A change too large for one card is refused with `too-large-change` and a suggested cut point; an unreadable live description is refused with `baseline-unreadable`; an edit that changes nothing gets `no-change`; and an edit against a description another approval wrote in the last 15 minutes gets `baseline-taken`, with no card.
- **A check after each edit.** The lease holder reads the description back after every approved edit (long and short) and records whether the approved text landed: match, previous-text, mismatch, not-matched or unknown. It never writes anything back. A bad result goes to the session that made the edit first, and to the Chief of Staff after an hour if still open. A session closes a result with `POST /github/pr-description/readback/:approvalId/resolve`.
- **A shell guard** (`github.prDescriptionGuard.enabled`). It refuses raw description edits (`gh pr edit` with a body, `gh api` and curl PATCH to a pull request, GraphQL `updatePullRequest`) on governed repositories. It refuses only while the readiness check shows the card path working end to end, checked every 15 minutes. If the card path stops working, the guard steps aside and a `pr-description-readiness` health warning names the reason; the warning clears itself once the path works again. While the guard is switched off, readiness does nothing at all.

The trust journal's reader version becomes 3 (2 is the bound board-policy card). Older machines ignore the new record types, so the worst case on an old machine is an extra approval card.

## What to Tell Your User

Nothing changes until these are switched on. Once they are, a long pull request description edit comes to your phone as one card showing exactly what changes, and you approve it with Face ID. After the edit, I check that GitHub shows exactly what you approved.

## Summary of New Capabilities

- The `pr-description-diff` approval card for long description edits.
- Description readback after every connector description edit, and `POST /github/pr-description/readback/:approvalId/resolve`.
- The raw-description-edit shell guard, active only while readiness is proven.
- The `pr-description-readiness` health warning.

## Evidence

Built to `docs/specs/pr-description-route.md` (converged at the six-round cap with no security findings). On the M5, through the heavy-turn wrapper: tsc clean; unit 129 files, 3196 of 3196 passed; integration 8 files, 111 of 111 passed; e2e 5 files, 9 of 9 passed, including the resolve route's 401 against the real server.
