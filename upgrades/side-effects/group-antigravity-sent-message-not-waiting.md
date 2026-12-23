On Antigravity, a message that has arrived can be reported as "NOT delivered", and Enter is pressed again. Seen on 2 of 5 messages of a person on 2026-12-22, one of them recorded as lost; none was lost. A false loss report hides a true one.
The rule that misreads it now skips a message that has Antigravity's input box further down: four lines of code in one place.
Left out: a lookup of the engine, other keys, any change for the other programs. No existing setting removes the harm.

# A message that arrived in an Antigravity conversation is not read as waiting

**Change class:** correction — corrects: observed: on 2026-12-22 two of five messages of a person to an Antigravity conversation were read as still unsent although they had arrived, and one was recorded as not delivered — surface: the check that a message typed into a conversation was really sent

## Summary of the change

Tier 1. `isMarkerAtLivePrompt` in SessionManager.ts, the reading shared by all programs without a rule of their own, has a rule made for Pi: a text between two ruled lines is still waiting. That rule now skips a line that starts with ">" when a second ">" line stands directly under a ruled line further down. That second one is Antigravity's input box.

## Decision-point inventory

One existing decision: is the message still in the input box? It gets one more kind of evidence for "no".

## 1. Over-block

Less than before: no repeated Enter and no loss report for a message that has arrived.

## 1b. Simplest robust route

Asking which engine runs would not work: the lookup that feeds this check knows only Claude and Codex and says "unknown" for Antigravity. Teaching it a third name would change every other caller. The screen shows the difference by itself.

## 2. Under-block

- A ">" inside a waiting message does not count as a box: Antigravity indents every further row of a message, and a box line must stand directly under a ruled line. The recording of a message with two rows shows the indent.
- A waiting message that takes three or more rows on the screen is not found by this rule, before and after the change. That is an older limit and is not touched here.
- A long message that Antigravity shows as "[Pasted text ...]" is not found in the box, sent or not. That is so today and stays so.

## 3. Level-of-abstraction fit

The exception stands inside the one rule that gave the wrong answer.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md this is a fact read from the screen, feeding an existing check. Nothing in the text is judged.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

- The later watcher for stuck input asks the same function and gets the same answer.
- The first message of a new session has its own check before Enter (#4984). It is not touched.
- Claude, Codex and Gemini CLI do not use this rule for their input. Pi's waiting text stays found, also below quoted lines with the same text; a test for that is added. The existing tests are unchanged.

## 6. External surfaces

None.

## 6b. Operator-surface quality

Not touched.

## 6c. Delight the user

Not visible. A loss report can be believed.

## 7. Multi-machine posture

Each machine reads its own terminal windows. No state.

## 8. Rollback cost

Revert the commit. The false reports then come back. No data is involved.

## Self-action

Fewer repeated key presses. None is added.

## Seen before

- **Searched:** the history of `isMarkerAtLivePrompt`, the tests that name it, and the server log of 2026-12-22
- **Found:** two repairs of the same function. #4386 (9155d88793, 2026-12-06, CMT-2795) for sent messages in the history of Codex, and #4893 (95e1b14e20, 2026-12-21) for the input box of Claude
- **Differs:** those two concerned Codex and Claude, where a sent message was found by the program's own sign. Here the sign is ">", which the function did not know, and Pi's rule answered instead. It is the second place, after the check before the first Enter (#4984, 2026-12-22), that did not know Antigravity's box

## Evidence pointers

- Server log 2026-12-23T05:34:04Z and 05:46:33Z: "Injection stuck"; 05:46:42Z: "The message is NOT delivered". Antigravity's transcript has both messages at 05:34:04Z and 05:46:33Z, each followed by an answer.
- tests/fixtures/antigravity-cli/tui/busy-generating.txt: today's code says "waiting" for a sent message.
- The old and the new function were compared on all recorded screens with every visible line as the message: 259 readings, 1 differs.

## Constitutional review

Checked on the final draft; two points. A run on the first draft had also said that a ">" inside a waiting message could be taken for the box; that draft was changed.

- "The four-retry ceiling has no demonstrated basis." It is older and not touched. After the four attempts a second watcher goes on, so a slow terminal is not given up.
- "Terminal content reproducing that layout could cause a waiting message to be classified as sent." It would need, below the waiting message, a line that starts with ">" in the first column directly under a ruled line. Below Antigravity's box stands only its footer, and it indents every further row of a message. Never seen; if it happened, the check would go back to what it does for a message it cannot find.

## Class-Closure Declaration

unbounded-self-action: n/a. No loop, attempt or schedule is added.

## Second-pass review

**Reviewer:** Ladder Operations

**Verdict:** PASS, after one HOLD that was fixed.

First look: HOLD. "I ran the old and new functions with two history lines beginning with > (the first quotes the marker), a blank line, then a Pi input box with the same marker between two rules. The answer changed from waiting to sent, suppressing Enter recovery for a real draft." The exception was moved into Pi's rule and needs Antigravity's box; the case is now a test.

Second look (draft 77691c57): "I reran the original and revised prompt readers on the captured Antigravity panes and targeted Pi, Claude, Codex and Gemini cases. Only the sent Antigravity message changed to sent, the waiting Pi message below quoted history stayed detectable, and the existing three-row limit was unchanged."
