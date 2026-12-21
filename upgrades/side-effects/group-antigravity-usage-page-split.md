# Side-Effects Review — the Antigravity quota reader opens the "Usage" screen

**Version / slug:** `group-antigravity-usage-page-split`
**Date:** 2026-12-21
**Author:** Echo, Gemini Support
**Change class:** correction — corrects: observed: on 2026-12-21 the page the Antigravity quota reader opens showed no usage, because Google split "Models & Usage" into "Models" and "Usage"; the reader would have returned no reading — surface: the reader opens the "Usage" screen and its parser accepts that screen's heading
**Second-pass reviewer:** a non-author reviewer (see below)

## Summary of the change

Tier 1: one address and one heading rule, undone by a revert.

1. `src/providers/adapters/antigravity-cli/quotaReader.ts`: `ANTIGRAVITY_USAGE_URL` asks for `settingsScreen=Usage` instead of `settingsScreen=Models`.
2. `src/providers/adapters/antigravity-cli/usagePage.ts`: one `USAGE_HEADING_RE` replaces four copies of the old heading pattern. It accepts the old "Models & Usage" heading, or "Usage" followed by "Manage your plan, model quota".
3. `src/providers/adapters/antigravity-cli/signInHandOff.ts`: the sign-in helper is told to look for "Your plan" on the "Usage" page.

## Related work

The approved design `docs/specs/antigravity-ai-pro-lane.md` section 6.2 owns this reader, and #4209 built it. The open pull request #4249 adds pre-tool guards for Antigravity sessions and does not touch the reader or its parser.

## Decision-point inventory

- **Whether a page is the usage panel** — invariant: a fixed page structure, matched exactly. A page that matches neither heading is refused as before.

## 1. Over-block

If Google rewords the line under the heading, the page is refused and no reading is written. The previous rule failed the same way.

## 2. Under-block

None added. "Usage" alone is in the sidebar of every settings screen and is not accepted; a test covers the "Models" screen.

## 3. Level-of-abstraction fit

The address stays in the reader and the heading rule stays in the pure parser.

## 4. Signal vs authority compliance

No new authority. The parser reads structured page text, not a person's meaning.

## 5. Interactions

- **Credit check:** the paid-credit verification in `src/commands/antigravityWiring.ts` imports the same address, so it opens the "Usage" screen too. On 2026-12-21 neither screen showed an AI-credit overflow setting for the account read, so that check returns "unreadable" on both and keeps refusing the run, as before.
- **Identity, plan and skeleton checks:** unchanged, and they run on the new page.

## 6. External surfaces

One page view in the owner's own signed-in browser, as before, at a different address on the same site.

## 7. Multi-machine posture (Cross-Machine Coherence)

machine-local BY DESIGN: the reading runs on the machine that holds the account's browser profile, and the result reaches the other machines through the existing account store.
machine-local-justification: physical-credential-locality — the browser profile's Google session lives on that machine's disk.

## Self-action

unbounded-self-action: none; the 45-minute reading interval is unchanged.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the reader, its parser, its tests and the design document for the page address and heading
- **Found:** none found; this is the first change to the page since the reader was written on 2026-12-01
- **Differs:** not applicable

## Second-pass review

**Reviewer:** a separate non-author reviewer. PASS on 2026-12-21, on commit 052a95ae. Two one-line edits followed its notes: the display name in two test fixtures, and the wording of the sign-in cue.
