# Side-effects review: pending steers read busy; soft wall wording needs a CLI line

**Version / slug:** `steer-list-busy-soft-wall`
**Date:** `2026-12-16`
**Author:** `Echo`
**Second-pass reviewer:** `Identity (independent non-author reviewer): CONCUR`
**Change class:** correction — corrects: observed: on 16 Dec 2026 a busy Codex session's pending steer list read as idle, so recovery typed /compact mid-task, and ordinary message text set the "window used up" flag on several sessions — surface: messages to a busy Codex session stay stuck in its input box behind a refused /compact, and the owner is told it cannot reply while it is working

## Summary of the change
Tier 1, 4 files, about 60 lines. `classifyTurnScreen` now skips Codex's steer list ("• Messages to be …", matched on its first words so a header wrapped on a narrow screen still counts) as well as the queued-input list, up to three stacked blocks, when looking for the activity line above the input box. `detectContextExhaustion` now counts the five soft wordings only on a CLI-rendered line (starting with an error mark ■ ✗ ⚠ or "error:", or the CLI banner offering /compact or /clear, optionally under ⎿), unless the existing CLI frame is present. Effort: two rounds (the non-author review found prose starting with "Error", ordinary ⎿ tool output and a wrapped steer header; all three are fixed and tested), one commit per round.

## Seen before
- **Searched:** "Queued follow-up inputs", "bareExhaustionPhrases", "cliErrorFrames", "steer", "Messages to be submitted" in git history and tests of src/monitoring.
- **Found:** #4736 (Dec 2026) added the queued-block skip to the turn check; the narration guard for the bare "conversation too long" phrase landed in Nov 2026 (2026-11-18 history), covering only that phrase.
- **Differs:** the turn check now also knows the steer list, including a wrapped header; the detector extends the narration guard to the five soft wordings, which the earlier guard explicitly left untouched.

## Decision-point inventory
- Turn check (`classifyTurnScreen`): invariant screen parse; it gains one more recognised block. It feeds the /compact and respawn guards, which hold on busy or unknown.
- Wall detection (`detectContextExhaustion`): signal feeding SessionMonitor and SessionRecovery; it gets stricter for the soft wordings only.

## 1. Over-block
The turn check now reads busy in one more case (an activity line above a steer list), which only withholds /compact or a respawn. A real wall shown only in an unframed soft wording would now be missed. Claude's real wall renders with "Press esc twice" or "Error during compaction", and Codex auto-compacts and renders errors with "■", so no real case is known to lose coverage.

## 2. Under-block
A message that quotes a full CLI-rendered error line, starting with "■" or "Error", still matches. That is much rarer than today's any-line match. A steer or queue block that wraps oddly is still parsed by its header line only.

## 3. Level-of-abstraction fit
Both fixes are in the two functions that hold the faulty logic. No new layer.

## 4. Signal vs authority compliance
Detection stays a signal, now with fewer false positives. The turn check only makes the existing guards more conservative.

## 4b. Judgment-point check
No new judgment point.

## 5. Interactions
SessionMonitor's latch uses `detectContextExhaustion`, so fewer false latches will be set. Latches already saved in recovery-state.json are not cleared by this change; that remains an operator decision. PresenceProxy and the stall-evidence path read the same detector and get the same narrowing.

## 6. External surfaces
Fewer false "cannot reply" notices to users. No API or config change.

## 7. Multi-machine posture
Machine-local by design: pure functions over the local pane text, with no state.

## 8. Rollback cost
Revert the commit. No migration and no stored data.

## Conclusion
Ship as a correction.

## Evidence pointers
Author hand checks on the exact tree: the turn check on 9 screens (including the real saved 0.177.3 screen, a wrapped header and the at-end-of-turn list), and the detector on 17 texts (including the two reviewer cases) (the new cases plus the existing framed-error fixtures), all as expected. Narrow type check of both source files: exit 0. Silent-fallback replay: 0 -> 0 on both files. No new waits.
Screen sw48 on 48c59a95 was red, 1 of 90: an existing deferral test set its latch with a plain-text pane that names a full window, which this change correctly no longer counts. Correction: that test's latch is now set by the real CLI error shape; its later idle pane stays plain, so recovery still rests on the saved latch; a new test proves that the same plain text on a fresh topic never latches, defers, compacts or kills. Whole-file replica of the detector unit test (a vitest-compatible stand-in using vitest's own expect and spy packages, validated by passing all 55 cases on unchanged main): the red head reproduces the screen's single failure exactly; the corrected tree passes 57 of 57; the corrected test file against unchanged main code fails exactly the two new plain-text cases.

## Second-pass review

**Reviewer:** Identity (independent non-author reviewer), 2026-12-16
**Independent read of the artifact: concur**
"Identity CONCUR on 46a330f43521efb4551f27092c99663f73865516 tree 2000f8ec on 64311b97. Verified exact diff f0a5b7cc. All three prior reproductions are corrected. Type-stripped production functions passed 12 direct detector assertions, three additional positives and ten busy/idle checks including both stacking orders. CLI-shaped quotations can still look like genuine errors and unusually truncated screens remain a limitation. The existing latch is unchanged. This lifts my independent review hold for composition and ordinary screening only. I did not run Vitest or alter any saved state."

**Delta review after screen sw48:** Identity (independent non-author reviewer), 2026-12-16: concur
"I verified d6d188d831d113fb6c0860d702612df58e3a4fdb tree 75707a511a1965700004526419470b8390abb785, parent 48c59a95, delta bb86883c55ae9801. Only the unit test and evidence changed. WALL sets the initial latch. The busy turn past 30 minutes still defers without compaction or kill and the sole attempt remains for idle recovery on plain prose. The same prose on a fresh topic has its own negative assertions. I concur for a fresh focused screen under the Chief and Turns. Review only, no test run or session action."
