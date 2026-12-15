# Side-Effects Review — the first message is typed only on the ready prompt

**Version / slug:** `first-message-ready-only`
**Date:** `2026-12-14`
**Author:** `Echo`
**Second-pass reviewer:** `Identity and security levels (non-author read of the two write points)`

**Change class:** correction — corrects: observed: 2026-12-14 the first message of a starting session was typed with Enter into a screen that was not the prompt (a resumed session under another login quit on the account-owner screen, many times in one day) — surface: the first-message write in session startup

## Summary of the change

When a session starts, instar waits for the prompt and then types the first message with Enter. Two paths typed it without a positive reading of the prompt at the moment of the write:

- After the readiness wait timed out, the message was typed into any live pane that was not a recognised numbered menu ("attempting injection anyway"). An unrecognised dialog got the Enter, which picks its focused row.
- On the ready path, the message was typed after a settle wait of one or five seconds without reading the pane again, so a dialog that opened in that time also got the Enter.

The change, in `src/core/SessionManager.ts` and `src/core/claudeReadinessProbe.ts`:
- `firstMessagePaneState` judges the pane from ONE capture: the account-owner dialog, a choice-screen footer and the prompt are all read on the same frame, so an earlier ready frame can never vouch for a later one. A choice-screen footer wins over a ready reading, because an unrecognised dialog can carry the prompt glyph on its focused row. A ready reading also needs independent prompt evidence (`tailHasPromptEvidence`): a glyph line with nothing typed after it, a Claude Code prompt footer, or a glyph line followed by a Codex status line (one carrying " · "). A footerless dialog whose focused row reads "❯ Quit" has none of these, so it is not ready.
- `awaitFirstMessagePrompt`, on both paths (after the settle wait, and after a readiness timeout): returns only when one capture reads as the ready prompt. A menu or dialog is refused at once; anything else (a repaint, an unreadable pane) is read again every half second for up to three seconds, then refused.
- At the moment of the write: the two first-message calls pass a write gate through `injectBootstrap` and `injectMessage` to the step that types inside the per-pane injection queue. That step takes one more capture and types nothing unless it reads as the ready prompt, so a dialog that opens after the message was queued is caught too.
- Before each delayed Enter (after a paste: half a second for Claude, and the two Codex Enters): the Enter is pressed only on positive evidence, from one capture, that the input box holds the message (`tailShowsComposerWithText`: a prompt line with a paste placeholder or the start of the message, a Claude prompt footer, or a Codex status line) and no dialog shows. Otherwise (a menu, a footerless dialog, an unreadable pane) no further key is pressed. The text may be sitting unsubmitted, so the pending record is kept but marked do-not-replay (a replay could type it twice), and one report says the outcome is uncertain.
- On any refusal nothing is typed, the durable pending-inject record is kept (only a hand-off clears it), exactly one degradation report is made (the queued-refusal and failed-write reports of the queue are not added on top), and the call throws as the menu refusal already did; a tracked Codex row is marked dispatch-failed as the confined-write refusal does.
- `paneShowsDialogFooter` reads the last lines for the footer of any choice screen ("Enter to confirm", "Esc to cancel", "Press enter to continue", a "to select" or "to navigate" hint with Enter). It is only ever used to refuse typing, never to press a key.

## Decision-point inventory

- Whether the first message may be typed now: `invariant`: a fixed reading that only ever moves toward not typing; no new action is added.

## 1. Over-block

The named cost, accepted: a prompt the probe fails to recognise, on either path, now waits for re-delivery (next server boot while the record is unexpired, or the bridge respawn on the next inbound message) instead of a blind type. A repaint that returns to the prompt within three seconds still gets the message. A footer phrase in normal output just above a fresh prompt could hold one first message; that costs a held message, never an answered dialog.

## 2. Under-block

A dialog that shows a Claude Code prompt footer below it, or a " · " line below its focused row, would still pass the evidence test. If a Codex session shows no status line and no prompt glyph after its first Enter, its second Enter is held and the delivery is reported as uncertain although the first Enter may already have submitted it. A Codex first message that the delivery journal defers (an older row of the same conversation is still active) is later dispatched by the journal drain, which does not take this gate.

## 3. Level-of-abstraction fit

Both first-message calls are in `handleReadyAndInject`, so the bounded wait covers cold spawns, moved-topic respawns, resume placement and the boot re-delivery; the write gate runs in the one step that types, inside the per-pane queue. A first message into an already running session that is reused is not gated (that session is not starting).

## 4. Signal vs authority compliance

The pane reading is the signal the readiness wait already uses; the only authority added is to hold a message, never to press a key.

## 4b. Judgment-point check

No judgment point is added.

## 5. Interactions

- The startup-death restarter and the resume fresh-spawn retry are unchanged; a held message stays in the pending-inject record they and the boot sweep already use.
- The recognised account-owner screen is still answered during the readiness wait, before this check runs.
- Two tests in `tests/unit/resume-follows-account-dead-pane.test.ts` mocked the pane as unknown and expected a type after the timeout; they now read the pane as ready, keeping their subject (no fresh retry on those paths).
- The case in `tests/unit/inject-refuses-menu-pane.test.ts` that pinned the old blind type is replaced by its reverse.
- `tests/unit/session-manager-pending-inject-wiring.test.ts` fakes readiness on an empty pane; its pane now reads as ready too.
- `tests/e2e/codex-session-lifecycle-reliability.test.ts`: its mock Codex now prints a prompt line, so its first message passes the check instead of being typed blind.

## 6. External surfaces

None. No route, setting or stored format changes.

## 7. Multi-machine posture

machine-local-justification: physical-credential-locality. The pane is read on the machine running the session, under the login of that machine.

## 8. Rollback cost

Revert the change. The first message is then typed blind after a timeout again.

## Conclusion

The smallest change that stops the first message pressing Enter on a screen that is not the prompt, on both write points.

## Seen before

- Searched: main on 14 Dec for the first-message write, the menu refusal, startup-death restarts and the account-owner screen.
- Found: the August menu refusal on the timeout path, the 11 Dec startup-death restarter and owner-screen answer, and the 14 Dec recognition fix.
- Differs: the menu refusal held only numbered menus and kept the blind type for every other pane; this types after a timeout only on a positive ready reading, and reads the pane again after the settle wait.

## Second-pass review (if required)

**Reviewer:** Identity and security levels session (non-author), static CONCUR on version 4, 14 Dec: the delayed Enter needs fresh evidence on both paths and keeps the tracked lease check; an unreadable pane and both dialog fixtures withhold Enter, mark the uncertain paste do-not-replay and report once. Limits kept visible in section 2: a generic separator below a focused row can resemble a Codex status line, and a journal-deferred send skips this gate.

## Evidence pointers

- `tests/unit/inject-refuses-menu-pane.test.ts`: a footerless dialog with the glyph on its focused row gets no key; a refusal at the write of a queued first message is reported once; a dialog with a footer, a footerless dialog and an unreadable pane after the paste each stop the delayed Enter, are reported once, and mark the record do-not-replay, while a box that shows the pasted message is still submitted with no footer; `tailHasPromptEvidence` accepts the Claude box, the bare prompt, a Claude footer and the live Codex ready pane, and refuses the focused dialog row. After a timeout a still-booting pane, an unreadable pane and an unrecognised dialog with a confirm footer get no key; after a positive ready reading, a dialog or numbered menu that opened during the settle wait, a pane that turns unreadable, and a screen that never returns to the prompt get no key; a dialog that appears between the check and the write is caught at the write; a repaint that returns to the prompt and the ready prompt are typed into; one capture gives both the classification and the footer.
- `tests/unit/resume-follows-account-dead-pane.test.ts`: the dead-pane cases keep their subject with a pane that reads ready.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable (a pane reading in server code).
