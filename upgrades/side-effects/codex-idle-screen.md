# An idle Codex conversation is recognised again: side effects

**Change class:** correction — corrects: observed: since 2026-12-12 four accepted engine changes away from Codex 0.177.3 waited 4 to 99 minutes and none was applied by waiting, because its screen layout always read as busy — surface: a requested engine or model change of a quiet Codex conversation goes through by itself

Tier 1. Runtime file: src/core/codexIdleReading.ts. Test file: tests/unit/codexIdleReading.test.ts.

- **Harm removed.** A Codex 0.177 conversation never read as idle, so an accepted engine, model or thinking change of it never applied by waiting.
- **Smallest change.** One small function in the idle reading. It checks the empty box and asks the existing turn check whether work is running.
- **Which setting removes it.** None. Codex can be started without the full screen, but on a real screen that alone still reads busy: the drawn lines and the shorter information line stop the old reading too.
- **Left out on purpose.** A change to the adapter that judges message delivery; a new setting; retries; a time limit after which a change is forced.
- **Over-block.** Less than before. An unknown layout still reads busy.
- **Under-block.** A wrong "idle" would restart a conversation during work. It needs the untouched dim placeholder, the cursor at its start, both drawn lines, a steady screen, no working hint and no waiting-message header anywhere on screen, and no activity line above the box. The reading is repeated inside the lock just before the restart. Known limit: a turn that shows none of these signs would be missed, for example when so many messages wait that their header has scrolled off too. Never seen.
- **Layer and authority.** The reading already decides when a waiting change may go through. No new authority. See docs/signal-vs-authority.md.
- **Interactions.** Only the waiting engine, model and thinking change uses this reading. Older Codex layouts are read as before.
- **External surfaces.** No route, setting or message changes.
- **Multi-machine posture.** Machine-local by design: each server reads the screens of its own machine.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of src/core/codexIdleReading.ts and src/core/CodexComposerAdapter.ts, open pull requests that touch them, and other readers of the Codex input box.
- **Found:** #4520 brought this reading, for the older layout. The turn check in src/monitoring/ContextCompactionControl.ts already knows the new layout.
- **Differs:** the first reading was right for the Codex of its time; the layout changed. The turn check knows whether work runs, not whether the box is empty, so it is used here and not copied.

## Constitution check

One run on this record, completed, two possible violations.

- **Verify the State, Not Its Symbol.** The screen is a sign of idleness, not the state itself. True, and so for the reading that exists. Answered by asking for several independent signs at once; after this point was raised, the working hint anywhere on screen was added, because a detail line under the activity line would have hidden a running turn. The review added the waiting-message header.
- **Structure Decides Alone Only on an Exact Match.** An unknown layout keeps a change waiting. That is the safe side: waiting loses nothing, and the documented restart stays available. A model call for each reading would be a second mechanism for a rare case.
