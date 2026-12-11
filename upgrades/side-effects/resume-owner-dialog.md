# Side-Effects Review — answer Claude Code's account-owner question on resume

**Version / slug:** `resume-owner-dialog`
**Date:** `2026-12-11`
**Author:** `Echo`
**Second-pass reviewer:** `pending`

## Summary of the change

When instar resumes a Claude Code conversation (`claude --resume <uuid>`) under a different login than the one that started it, claude 2.1.337 shows "This session belongs to another account" with three unnumbered rows: Exit Claude Code (focused by default), Change login, and Copy to <login> and continue. The readiness probe did not see a menu (no numbers) and read the focused row's `❯` as the input box, so the pane classified ready and the first message's Enter selected Exit. The session quit with code 0 and no model call.

New module `src/core/accountOwnerDialog.ts`: `parseAccountOwnerDialog` reads the dialog only when its footer ("Enter to confirm") is the last non-blank line, with "Started as" and "Logged in as" lines above the rows. `paneShowsAccountOwnerDialog` also recognises a reworded dialog by its headline above that footer. `answerAccountOwnerDialog` moves the focus toward the row whose words read "Copy to <the Logged in as login> and continue", re-captures after every arrow to confirm where the focus is, and presses Enter only when the re-captured focused row is that row. At most 3 arrows, each followed by at most 8 re-captures 200 ms apart.

Enter on the Copy row opens a second dialog at once (live check on 2.1.337): "Copy this session to <login>?", a warning line, rows "Continue" and "Go Back", footer "Enter to confirm · Esc to cancel". For about 0.6 s no row is focused, then the focus settles on "Go Back". `parseCopyConfirmDialog` recognises it strictly: the headline names the same login as the first dialog, the footer is the last non-blank line, and the rows are exactly "Continue" and "Go Back". After the first Enter the driver re-captures every 200 ms, up to 3 s for the second dialog to appear and up to 3 s more for a row to be focused. It then moves the focus to "Continue" (at most 2 arrows, each verified by re-capture) and presses Enter only when the re-capture shows the cursor on "Continue". If the second dialog never appears, never gets a focused row, or differs in any way (other rows, another login), nothing more is sent and the outcome is `unverified` or `unrecognised`, reported like the first dialog. The second dialog also always reads as a menu, focused or not.

The CLI's own warning on the second dialog says that continuing shares the conversation's history, including the files Claude read, with the new account. Choosing Continue is acceptable because every login instar swaps between belongs to the same owner, under the standing rule that every agent uses every account; the history stays within that owner's accounts.

Wiring: `classifyPaneReadiness` (`src/core/claudeReadinessProbe.ts`) returns `menu` for the dialog. In `src/core/SessionManager.ts`, `detectClaudePrompt` returns false for it, `classifyPaneState` returns `menu` for it on the wider 20-line capture, and `waitForClaudeReady` (both phases of `waitForClaudeReadyWithRetry`) calls the new `answerAccountOwnerDialogIfShown` once per wait before each readiness read. Every spawn path that waits for readiness before typing (`handleReadyAndInject`, `injectAfterReady`, the triage spawn) is therefore covered, and the message waits for the real prompt after the dialog. Keys go through the existing `sendKey` (confinement refusal and the per-pane write queue apply). Transcripts and `session-owner` records are not touched. Also a row in `specs/provider-portability/06-state-detector-registry.md`.

## Decision-point inventory

- `classifyPaneReadiness` — modify — the dialog is a `menu`.
- `SessionManager.detectClaudePrompt` / `classifyPaneState` — modify — never ready / `menu` on the dialog.
- `answerAccountOwnerDialog` — add — the one actuation: choose Copy by its words, verify, Enter; then choose Continue on the confirmation by its words, verify, Enter.

## 1. Over-block

A pane whose last non-blank line starts with "Enter to confirm" and which carries "Started as" / "Logged in as" lines, or the "belongs to another account" headline, is held as a menu. Ordinary output ending in that footer with those lines is not a known shape. The folder-trust dialog shares the footer and is tested not to match. A pane whose bottom has a "Copy this session to" line above that footer also reads as a menu.

## 2. Under-block

A future wording without the headline, the Started/Logged lines and the footer would not be recognised at all, and the old behaviour (typing into it) would return. That is the general state of this probe (CMT-1044, no upstream canary). The other cars' startup-death restart and swap checks catch a session that then exits. If the confirmation dialog changes wording, the session is left at it after the first Enter, with no further key and a loud report. A reworded dialog that IS recognised but whose Copy row is not found gets no keys and a loud report; the session is left at the question and its first message is refused by the existing menu branch of `handleReadyAndInject` (pending inject retained).

## 3. Level-of-abstraction fit

Same place as the other startup dialog handling: the readiness wait, which already auto-accepts the consent dialog in `detectClaudePrompt`. Recognition is pure (text in, verdict out) next to the readiness probe; the actuation is a small dependency-injected function, so it is testable without tmux.

## 4. Signal vs authority compliance

- [x] No — this change produces a signal consumed by an existing gate, plus one narrow actuation that answers a known question in the only way that keeps the conversation (the same kind as the consent auto-accept).

The actuation fails closed: anything not positively verified sends no Enter.

## 4b. Judgment-point check

No competing-signals judgment. A deterministic recogniser on literal screen text with a fail-closed rule.

## 5. Interactions

- Confined sessions: `sendKey` refuses keys into a confined session, so the answer sends nothing there and the D2 startup driver keeps its own handling.
- A pane mid-submit (`injectionSequencer().isBusy`) is skipped for that poll and retried on the next.
- Slack stuck-session path (`server.ts`) treats `menu` as "leave it alone", so a session on this dialog is not killed by that path.
- `PermissionPromptAutoResolver` matches numbered rows only, so it does not act on this dialog.
- Up to about 12 seconds added in the worst case to a resume that shows the dialogs (arrows and re-captures on both, plus the waits for the confirmation), inside the existing readiness timeout; about 2 seconds on the normal path.

## 6. External surfaces

None new. Logs: one line on answer, one loud error and a `SessionManager.accountOwnerDialog` degradation report when not answered (the login in reported rows is masked).

## 7. Multi-machine posture

Machine-local by design: it acts on a local tmux pane during a local spawn. No state.

## 8. Rollback cost

Revert the commit; no state, config or migration.

## Conclusion

Smallest change that stops resumed sessions from exiting at the account question, fail-closed on any wording it does not know.

## Evidence pointers

- Reproduction captures (claude 2.1.337, Studio, 2026-12-11): the dialog at 0.79 s and still on screen at 24 s.
- Live check on 2.1.337 (2026-12-11): the focus order is Exit, Change login, Copy (2 Downs reach Copy), and Enter on Copy opens the confirmation, unfocused for about 0.6 s and then on Go Back.
- `tests/unit/account-owner-dialog.test.ts`: captured screen fixtures for both dialogs (login replaced); recognition, trust dialog untouched, ready prompt unchanged, Copy and Continue chosen by words, the full two-step path, the confirmation unfocused and then focused, a reworded confirmation or one naming another login (no key after the first Enter, reported), a confirmation never focused or never shown (unverified), missing/reworded/mismatched Copy row and unrecognised dialog send no keys, focus that does not move sends no Enter, move cap.
- `tests/unit/session-manager-account-owner-dialog.test.ts`: wiring through `detectClaudePrompt`, `classifyPaneState`, one answer per wait, unrecognised reported with no keys, and `waitForClaudeReady` answering then returning ready.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect: not applicable (a code defect in session startup).

## Second-pass review

**Reviewer:** fresh non-author reviewer helpers of Echo Bugs, briefed without secrets, read-only. First step (owner dialog): CONCUR 01:18 PT Fri 11 Dec 2026, no named harm; recognition needs "Enter to confirm" as the last non-blank line, so a conversation quoting the dialog can never match; keys only after a strict parse naming the logged-in login; Enter only after a re-capture shows focus on the Copy row; consent and trust handling unchanged. Second step (Copy this session confirm): CONCUR 01:27 PT, no named harm; the confirm matcher needs the footer last and the headline above it, so no ready prompt or trust dialog newly reads as a menu; Enter only on the row found by its words after a fresh capture; never a second Enter on the first dialog; worst path about 11 s, real screens about 1.5 s. Non-holding notes: Slack and app callers wait 15 s with no retry, so a pathologically slow repaint could end the answer near that deadline; a key queued behind another write reads as focus not moved and fails safe (no Enter, reported); re-capture the dialogs on each Claude Code update.
