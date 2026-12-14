**Change class:** correction — corrects: observed: two hand-offs typed into an idle session sat unsubmitted for 9 minutes because the stuck-paste retry was spent once per session — surface: session monitor stuck-paste retry

# Side-Effects Review — stuck-paste retry re-armed per injection

**Version / slug:** `stuck-paste-retry`
**Date:** `2026-12-14`
**Author:** `Echo Bugs session`

## Summary of the change

`SessionManager.rawInject` now clears the session's `pasteRetried` flag when it types a new message, next to the idle-clock reset it already does there. The monitor tick's stuck-paste branch uses `pasteStuckAtLivePrompt` (new, `src/core/stuckPaste.ts`) instead of the inline pattern `/\[Pasted text #\d+\]/`. The helper accepts `[Pasted text #N]` and `[Pasted text #N +K lines]`, and only on the live input: the last line starting with `❯` and its wrapped lines up to the box rule.

## Decision-point inventory

- The monitor's "press Enter on a stuck paste" decision: unchanged gates (idle footer, no active processes, first idle tick of the episode, pane not mid-submit, server not shutting down); changed in two ways: the retry is re-armed by each injection instead of once per session, and only a placeholder on the live input line counts. Classification: invariant (a deterministic recovery for a known terminal race; no competing signals).

## 1. Over-block

None: this change can only add a recovery press, never refuse anything.

## 2. Under-block

- A swallowed Enter on a message that reaches the input box by a route other than `rawInject` (a human typing) does not re-arm the retry. The monitor's first retry still covers it once, as before.
- The per-message ladder in `verifyInjection` still looks for the message's first characters, which a collapsed paste hides, so it reads a stuck paste as submitted; the monitor tick (this change) is what recovers it. Fixing the ladder is a separate change, owned by the Echo Bugs session.

## 3. Level-of-abstraction fit

The flag lives in the session manager next to the idle clock, and `rawInject` is the one place every typed message passes through, so the re-arm sits where the new input is known. The placeholder rule is a pure function with its own tests.

## 4. Signal vs authority compliance

The retry presses Enter only when the live input line holds the pasted-message placeholder and the session is idle. That is the state the press resolves (submitting the paste already typed there). No message content is judged.

## 5. Interactions

- Mid-turn: the branch runs only when the pane shows the idle footer and no tool process is running. A turn that is thinking with no child process also passes that gate (unchanged). Pressing Enter on a stuck paste then queues it, which is the delivery the paste was for.
- A pane mid-submit shows the placeholder by design; the existing `isBusy` checks still skip it.
- Bounded: one press per injected message. A paste that stays stuck after its press is not pressed again until another message is injected.
- `verifyInjection` and `StuckInputSentinel` are unchanged.

## 6. External surfaces

None. No route, config key, file format or agent-installed file changes.

## 7. Rollback cost

Revert the commit. No state to migrate.

## Seen before

Searched: git log on src/core/SessionManager.ts for "pasteRetried" and "Pasted text stuck"; git grep over upgrades/ for "Pasted text", "pasteRetried", "eaten" and "swallow".
Found: 2026-05-11, release 0.28.87 and side-effects stuck-input-sentinel: the single-shot verifyInjection Enter after a paste, and the persistent StuckInputSentinel. Release 0.28.92 (May 2026): a multi-shot verifyInjection ladder after the recovery Enter was eaten too. 2026-10-20, stuck-input-undelivered-alarm: the ladder reports a message still stuck after its last rung. 2026-11-30, async-injection-submit: the monitor's paste retry skips a pane that is mid-submit.
Differs: all of those keep the monitor's paste retry at once per session lifetime and its pattern at `[Pasted text #N]` only; this change re-arms it per injected message, accepts the `+K lines` form, and reads only the live input line.

## Second-pass review

**Reviewer:** Version Compatibility (non-author), 14 Dec 2026 05:08 PT, CONCUR: only a placeholder on the live prompt line triggers the retry; a choice dialog's cursor line never matches (checked by running the helper on dialog panes); the mid-turn gate is unchanged; at most one Enter per injection.
- The reader found the old pattern could press Enter into a dialog drawn over a stuck paste (it matched the placeholder anywhere in the last 15 lines); the live-line rule removes that. At the reader's suggestion a unit case now pins it (a dialog over a stuck paste, plain and boxed: no press).

## Conclusion

A small correction to an existing recovery: one flag cleared per injection and a stricter, wider placeholder check.

## Evidence pointers

- `tests/unit/stuck-paste-retry.test.ts`: the placeholder rule (both forms; history above an empty prompt; a choice dialog drawn over a stuck paste; quoted text; wrapped input; below the box), and the real monitor tick: two swallowed Enters in one session lifetime each recovered once, no second press for a still-stuck paste, no press for a history-only placeholder, the multi-line form recovered.
- Live proof waits on the next install round: the fix takes effect only on machines where it is installed, so the first live recovery is checked after that round.
- Not run on the build machine (the test line runs it). Narrow strict type check of the changed files: clean.
