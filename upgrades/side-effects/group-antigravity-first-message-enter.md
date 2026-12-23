When an Antigravity conversation starts, its first message is pasted but never sent, so it stays silent until a second message comes. Seen on 1 of 1 starts in a Telegram topic, on 2026-12-22, in the topic where the owner had asked for Antigravity.
The check before Enter now also recognizes Antigravity's input box, a plain ">" at the start of the line.
Left out: any change for Claude and Codex, a second try, a new setting. No existing setting removes the harm.

# The first message of an Antigravity conversation is submitted

**Change class:** correction — corrects: observed: on 2026-12-22 the first message of an Antigravity conversation in a Telegram topic was pasted and never submitted, because the check before Enter did not know Antigravity's input box — surface: the first message of every conversation that runs on Antigravity

## Summary of the change

Tier 1. `agyBoxHoldsMessage` in agyPatterns.ts says whether Antigravity's input box holds the pasted message. `firstMessageDelayedEnterCheck` in SessionManager.ts asks it first, after the two existing dialog tests. If it says no, everything runs as before.

## Decision-point inventory

One existing decision: press Enter after the paste, or hold the message? It gets one more kind of positive evidence. Without evidence the message is still held.

## 1. Over-block

Less than before. Still held: a message whose first line is shorter than eight characters and which is shown in full, a message shown in full that contains the prompt sign of Claude or Codex, and one whose first line has scrolled off the screen. Instar's own first messages are none of these in the case seen.

## 1b. Simplest robust route

The pane patterns of Antigravity live in one file, and the new function stands beside the menu test there. Adding ">" to the shared set of prompt signs was the other way: it would change every caller that reads a Claude or Codex screen, where ">" also marks quoted text.

## 2. Under-block

- An Antigravity screen with a question but without a ">" line, opened below our message in the half second after the paste, would get the Enter. None of the recorded screens looks like that; every recorded menu has the sign on the selected option.
- The "[Pasted text" note does not say whose text it is. The window has just been started and read as empty and ready, and only this server writes into it.

## 3. Level-of-abstraction fit

The check that already decides this still decides it.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md this is a hard fact, read from the screen, feeding an existing check. Nothing in the text is judged.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

- #4976 repaired the same check for Codex on the same day. This change does not touch its lines; joined with it, both apply.
- A screen that carries the prompt sign of Claude or Codex is never read as Antigravity's, so their results stay the same.
- The wait before Enter stays at half a second.

## 6. External surfaces

None.

## 6b. Operator-surface quality

Not touched.

## 6c. Delight the user

A person who writes in an Antigravity conversation gets an answer to the first message.

## 7. Multi-machine posture

Each machine reads its own terminal windows. No state.

## 8. Rollback cost

Revert the commit. The first message is then held again until a second one comes. No data is involved.

## Self-action

None.

## Seen before

- **Searched:** the history of `firstMessageDelayedEnterCheck` and agyPatterns.ts, the recorded Antigravity screens, and the server log of 2026-12-22
- **Found:** the check before Enter came on 2026-12-15 (#4728) with the signs of Claude and Codex; Antigravity had been added as an engine on 2026-12-03 (#4209). On 2026-12-22 #4976 repaired the same check for long Codex messages
- **Differs:** #4976 looks higher up for the known signs. Here the sign itself was unknown. This is the second engine held by the same check; Gemini CLI and Pi were not looked at

## Evidence pointers

- Server log, 2026-12-23T05:20:27Z: "no Enter pressed" for the first message, 915 characters. The session itself reports that this message reached it at 05:20:32Z joined to a second one.
- tests/fixtures/antigravity-cli/tui/pasted-in-full.txt and pasted-placeholder.txt: Antigravity 1.5.21, recorded 2026-12-22, half a second and more after the paste; the address removed.
- The function was run on all 19 recorded screens: yes for the three that hold a message. With the text of an already sent message it also says yes on two screens where that message stands above the empty box, which cannot matter, because only one Enter is pressed.
- One real run in a separate window: 14 lines pasted, Enter after half a second, answered.

## Constitutional review

One run, one point. It does not change the code.

- "[Pasted text #1 +41 lines]" shows a number and a line count, not whose text it is. True, and named under "Under-block". The same note is accepted for Claude and Codex today. Here the window has just been started, was read as empty and ready right before the paste, and only this server writes into it. If another text did stand there, Enter would send that text to the assistant; it would choose nothing in a menu, because a menu has its own ">" line below.

## Class-Closure Declaration

unbounded-self-action: n/a. No loop, attempt or schedule is added; the same single Enter is pressed or held.

## Second-pass review

**Reviewer:** Echo Bugs, the owner of this check

Verdict: PASS (a64f0fa8), on the diff with sha256 9f910e72. In the reader's words: "I ran the function's logic, copied from the diff, on all 19 recorded screens. It finds our message in full and as a placeholder. The trust, permission and slash screens are refused, alone and below our own message. A quoted '>' line inside the paste does not mislead it. Antigravity gets exactly one Enter, so an already sent message cannot be confirmed twice. A screen with the prompt sign of Claude or Codex returns no, so those two go on exactly as before."

The reader asked for one sentence of the evidence to be corrected; it now names the two screens with an already sent message. The test files, the types and the joined tree were not checked by the reader.
