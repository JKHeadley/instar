# Side-Effects Review — never /compact or restart a session that is mid-turn

**Version / slug:** `compact-while-working`
**Date:** `2026-12-16`
**Author:** `Echo Bugs`
**Second-pass reviewer:** `Echo Identity and Security Levels`
**Change class:** correction — corrects: observed: 2026-12-16 context-wall recovery typed /compact into three busy sessions after its 30-minute ceiling; one Codex session refused it mid-task and 12 messages piled up behind it in its input box — surface: a busy session is no longer sent /compact or restarted by context-wall recovery, and messages are not trapped behind a refused command

## Summary of the change

Tier 1, 2 source files plus tests and records. At 00:53 PT on 16 Dec the context-wall detector matched the broad pattern `context.*full` on three sessions at once (two Codex sessions and one Claude session), most likely on message text, not a real wall, and recovery deferred because they were working. At 01:23 the 30-minute deferral ceiling, meant for a session that shows no activity, overrode the deferral: recovery typed `/compact` into all three while they were mid-turn. In one Codex session, Codex answered "'/compact' is disabled while a task is in progress", the command stayed in the input box, and every later message pasted behind it (12 messages unread in that session). A check of all three confirmed that only that session was trapped; the other two had no /compact left in their input boxes. Recovery also logged each as "Recovered via /compact" because it judged success only by the wall text being absent.

Changes:
- `src/monitoring/ContextCompactionControl.ts`: new `classifyTurnScreen` returns busy, idle or unknown by position relative to the input box, never by a phrase anywhere on screen. The box is the last prompt line (❯ › >) directly under a horizontal rule. Busy means the status lines under the box carry a working hint (Claude's bottom bar; message text never renders there), or the line just above the box, after skipping a Codex queued-input block, is an activity line with an elapsed time ("• Working (4m 21s • esc to interrupt) · …"). Draft text in the box is ignored, so a long draft neither hides a busy line nor fakes one. A screen with no box falls back to a hint in its last 8 lines (that fallback keeps the old bottom-lines limits); a box edge with no prompt line (a draft taller than the capture) is unknown; null, blank or a capture that throws is unknown. 200 lines are captured for the turn check; the context wall is judged on the last 40 newline-separated entries of the same capture (a bounded recent window, not identical to tmux's own 40-line capture, and a trailing newline counts as an entry), so an old warning further up never makes a cleared session look stuck. The helper sends /compact only on a readable idle screen (`withheld-working` / `withheld-unreadable`, `sent: 'no'`). A refused or throwing send is `sent: 'maybe'`. While polling, a busy or unreadable screen is never success, and neither is Codex's "disabled while a task is in progress"; polling that ends busy or unreadable is `session-working` (outcome unknown), never a failed compaction.
- `src/monitoring/SessionRecovery.ts`: only a readable idle screen is acted on, checked at the start and again right before any restart on every path to it (no compaction available, timeout, error, or a thrown compaction); busy or unknown defers. The attempt is reserved before acting, so two concurrent checks cannot act twice, and it is given back on every deferral where nothing was sent or killed. A send that may have happened keeps the attempt. The action event fires only for an actual send or kill.

Effort: two second-pass rounds. Identity held v2 (a busy session could reach the restart after polling; a withheld /compact spent an attempt; a quoted phrase anywhere blocked recovery) and v3 (an unreadable screen read as idle; attempts and events did not follow what was actually sent; a bottom-8-lines rule missed a busy line above a long draft). All are fixed in v4, which was also checked against six live session screens (read-only capture). Identity held v4 on one regression: the wider capture also widened the wall check, so an old warning 80 lines up turned a cleared session into a timeout and a restart. v5 keeps the wall check on the last 40 lines.

## Decision-point inventory

- Context-wall recovery action (compact or kill): gains a deferral when the screen shows a turn in flight. *(invariant: the footer hint is shown only while a turn runs, so a session at a real wall never shows it; the action can only be withheld, never added)*

## 1. Over-block

A session truly at the wall shows an idle prompt, no busy line above its box and no hint in its status bar, so it is recovered. It waits when its screen cannot be read or a draft taller than 200 lines hides its box; that leaves a stuck session latched rather than risk a kill on a busy one, and recovery resumes as soon as the screen reads idle. A verbatim footer line printed as the very last output line above an idle box would read busy and wait until the next output.

## 2. Under-block

The broad detector patterns (`context.*full`, `context.*limit`) can still latch on message text. With this change a latched busy session is left alone; a latched idle session past the ceiling still gets `/compact`, which both engines accept and which preserves the conversation. Narrowing those patterns is a separate correction with its own tracked commitment.

## 3. Level-of-abstraction fit

The deferral sits in SessionRecovery's context-wall path, the one authority that chooses compact or kill, and the injection helper refuses on its own as a second line, because it is the code that types into the pane.

## 4. Signal vs authority compliance

The change only withholds an action. The "turn in flight" footer is an existing, shared signal already used by StuckInputSentinel, verifyInjection and CompactionSentinel for the same purpose.

## 4b. Judgment-point check

No new judgment point; an invariant guard on an existing one.

## 5. Interactions

The latch is kept, so recovery still acts once the session is idle. No attempt is spent on a working-screen deferral, so the attempt budget is unchanged for a real wall. SessionMonitor already treats `deferred` as "alive and producing work" and suppresses a user notice.

## 6. External surfaces

User-visible only as a fix: messages are no longer trapped behind a refused `/compact`, and a busy session is not compacted or restarted out from under its work.

## 7. Multi-machine posture

machine-local BY DESIGN: recovery acts on tmux sessions on the machine that runs them.
machine-local-justification: hardware-bound-resource — the tmux pane being inspected exists only on that machine.

## 8. Rollback cost

A revert restores the old behaviour; no state or config changes.

## Conclusion

A small guard that matches the comment the code already carried ("gated to a genuinely idle session") to what it does.

## Seen before

- Searched: "/compact injected while working", "context exhaustion recovery codex", "disabled while a task is in progress" (memory, handoffs, merged changes, failure log; 2026-12-16)
- Found: #3479 (2026-11-18), the group that brought the /compact rung and the transcript-growth gate with its 30-minute ceiling for sessions with no readable transcript onto main. Neither gate looked at the screen. No earlier change kept /compact out of a busy session.
- Differs: this checks the screen's turn-in-flight hint before acting, so the ceiling can no longer push an action into a busy session.

## Second-pass review (if required)

**Reviewer:** Echo Identity and Security Levels approves v5 d13dd127 (tree 5c2ce388, base 0ac333e0ee) as a Tier 1 correction. I verified the full diff digest and ran the extracted recovery methods with the real detector and simulated captures, clock and actions. The stale warning cleared with zero kills. The recent warning timed out and the idle fallback reached the mock kill once. Busy and unreadable checks prevented kills, and withholding preserved a later attempt at maxAttempts=1. No blocking finding remains for this correction. The reviewer checked each revision through v8 and confirmed that approval still applies. Changes after v5 were limited to this record, one expected test result and anonymized test inputs.

## Evidence pointers

- `tests/unit/context-exhaustion-recovery.test.ts`: a latched topic past the ceiling with a working screen is deferred with no /compact, no kill and no attempt spent, then recovers once idle; a `session-working` compaction result defers and never kills.
  v3 adds: a turn that starts between a failed /compact and the restart defers the restart; a thrown /compact still gets the fresh check; a withheld /compact spends no attempt and emits no event, and with maxAttempts 1 a later idle check still recovers; a quoted footer in older text does not block recovery.
- `tests/integration/context-compaction-control.test.ts`: no /compact into a Claude or Codex working screen; Codex's mid-task refusal is not reported as cleared. v3 adds: busy while polling is never success; busy then idle without the wall is cleared; unreadable is never success; idle with the wall at the deadline is a timeout; a quoted footer above an idle prompt is not a turn in flight.
- Live: server log 2026-12-16 08:53:36Z detected (pattern context.*full) and deferred three conversations; 09:23:43-56Z "Recovered via /compact" for all three while one of them was in a 78-minute turn.
