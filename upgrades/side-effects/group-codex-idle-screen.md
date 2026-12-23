- **Harm:** since Codex 0.177.3 was installed on 2026-12-12, four of four accepted engine changes away from Codex that had to wait (99, 99, 45 and 4 minutes) were not applied by waiting, because its new screen layout always read as busy.
- **Smallest change:** one small function in the existing idle reading, which reuses the existing turn check. No setting removes this harm: without the full screen the same picture still reads busy.
- **Left out on purpose:** the adapter that judges message delivery, a new setting, retries, a forced change after some time.

# Side-Effects Review — Group: an idle Codex conversation is recognised again

**Version / slug:** `group-codex-idle-screen`

**Change class:** correction — corrects: observed: since 2026-12-12 four accepted engine changes away from Codex 0.177.3 waited 4 to 99 minutes and none was applied by waiting, because its screen layout always read as busy — surface: a requested engine or model change of a quiet Codex conversation goes through by itself

## Summary of the change

The idle reading of a Codex conversation also accepts the layout of Codex 0.177: the empty input box between two drawn lines on the full screen. Tier 1, one function in one runtime file.

## Composition

The single member is upgrades/side-effects/codex-idle-screen.md, with its plain record upgrades/side-effects/codex-idle-screen.eli16.md and its release fragment upgrades/next/codex-idle-screen.md.

## Decision-point inventory

- `codexComposerIdleReading` — modify — invariant: idle only when the box is untouched and no sign of a running turn is on screen; everything else stays busy.

## 1. Over-block

Less than before: a quiet conversation on Codex 0.177 is no longer taken for busy. An unknown layout still is.

## 2. Under-block

A wrong "idle" would restart a conversation during work. All signs must agree, and the reading is repeated just before the restart. Known limit: a turn that shows none of these signs would be missed, for example when so many messages wait that their header has scrolled off too. Never seen.

## 3. Level-of-abstraction fit

The idle reading already answers this question. Simplest sound route: teach it the new layout there, and reuse the turn check that knows it. The delivery adapter stays as it is.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Only the waiting engine, model and thinking change uses this reading. Message delivery and the compact command do not.

## 6. External surfaces

No route, setting or message changes.

## 7. Multi-machine posture

Machine-local by design: each server reads the screens of its own machine.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A quiet conversation on Codex 0.177 reads as idle again. Shown on a real empty screen; not yet used on a live conversation.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, attempt or schedule is added; the existing wait stays as it is.

## Evidence pointers

tests/unit/codexIdleReading.test.ts.

## Seen before

- **Searched:** the history of src/core/codexIdleReading.ts and src/core/CodexComposerAdapter.ts, open pull requests that touch them, and other readers of the Codex input box.
- **Found:** #4520 brought this reading, for the older layout. The turn check in src/monitoring/ContextCompactionControl.ts already knows the new layout.
- **Differs:** the first reading was right for the Codex of its time; the layout changed. The turn check knows whether work runs, not whether the box is empty, so it is used here and not copied.

## Constitution check

One run on this record, completed, two possible violations.

- **Verify the State, Not Its Symbol.** The screen is a sign of idleness, not the state itself. True, and so for the reading that exists. Answered by asking for several independent signs at once; after this point was raised, the working hint anywhere on screen was added, because a detail line under the activity line would have hidden a running turn. The review added the waiting-message header.
- **Structure Decides Alone Only on an Exact Match.** An unknown layout keeps a change waiting. That is the safe side: waiting loses nothing, and the documented restart stays available. A model call for each reading would be a second mechanism for a rare case.

## Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS on the second look. The first look found a false idle: messages waiting for a running turn, with the working line scrolled off the top. The header of waiting messages now counts as busy, and both cases are in the unit test. The reviewer checked the revised expressions with the installed turn check and the bottom rows of the real screen: both headers and the detail line read busy, the empty box reads idle. The limit with the header scrolled off too stands as recorded. The reviewer did not run the tests or the type check.
