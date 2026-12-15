# Side-Effects Review — the account-owner screen is recognised in any case

**Version / slug:** `owner-dialog-any-case`
**Date:** `2026-12-14`
**Author:** `Echo`
**Second-pass reviewer:** `Identity and security levels (recognition read before the screen)`

**Change class:** correction — corrects: observed: 2026-12-14 sessions resumed under another login quit at startup after Claude Code 2.1.347 printed the account-owner screen footer in lower case — surface: account-owner screen recognition

## Summary of the change

When a conversation is resumed under a different login, Claude Code shows "This session belongs to another account" with "Exit Claude Code" as the default row. Since an earlier change, instar recognises that screen and answers it with "Copy to <login> and continue", then "Continue". Every check in `src/core/accountOwnerDialog.ts` required the footer to read "Enter to confirm" with a capital E. Claude Code 2.1.347 prints "enter to confirm · esc to exit". The screen was no longer recognised, the focused row read as the input box, the pane counted as ready, and the first message with its Enter chose Exit: the session quit with code 0. The startup tail recorded for a session that died this way on 14 Dec shows exactly that screen.

The change, in `src/core/accountOwnerDialog.ts` only:
- The footer test ignores case, so both dialogs (the owner screen and its "Copy this session" confirmation) are read as before on 2.1.347.
- Fail closed: the headline as a whole line, near the bottom of the pane, with no ready prompt below it, makes `paneShowsAccountOwnerDialog` true whatever the footer says. The pane is then a menu, never ready, and nothing is typed into it. A shape that does not parse still gets no key at all, as before.

## Decision-point inventory

- Whether the pane shows the account-owner screen: `invariant`: a fixed text test that only ever moves toward not ready; it adds no new action.
- How the screen is answered: unchanged.

## 1. Over-block

A pane can now read not ready in one new case: the headline as a whole line near the bottom with no ready marker below it. A transcript sentence that quotes the headline is not a whole-line match, and a ready prompt below the headline clears it; tests cover both. The cost of a false not-ready is the existing not-ready path, never a lost message.

## 2. Under-block

This closes the under-block: a screen with a footer of a new wording or case no longer reads ready.

## 3. Level-of-abstraction fit

All callers (the readiness probe, the pane state read and the answer) use these two functions, so one file covers every resume path: topic respawn placement and account-swap continuity.

## 4. Signal vs authority compliance

The text test is the signal the readiness wait already uses; no authority is added.

## 4b. Judgment-point check

No judgment point is added.

## 5. Interactions

With recognition restored, the merged answer runs again exactly as it did before 2.1.347. The folder-trust dialog, which shares the footer, is still not mistaken for this screen.

## 6. External surfaces

None. No route, setting or stored format changes.

## 7. Multi-machine posture

machine-local-justification: physical-credential-locality. The screen is read in the pane of the machine running the session, under the login of that machine.

## 8. Rollback cost

Revert the change. Resumes under another login then quit again on 2.1.347.

## Conclusion

The smallest change that restores the reviewed answer on the current Claude Code, and keeps any future rewording from making the screen look ready.

## Seen before

- Searched: main on 14 Dec for the account-owner dialog, its readiness check and startup-death restarts.
- Found: the merged recognition and answer from 11 Dec, the repeated read from 14 Dec, and the startup-death restart.
- Differs: those match only a capitalised footer; this reads it in any case and fails closed on the headline.

## Second-pass review (if required)

**Reviewer:** Identity and security levels session (non-author), read of the recognition change before the screen on 14 Dec.

## Evidence pointers

- `tests/unit/account-owner-dialog.test.ts`: the 2.1.347 capture parses and is a menu on the full pane and the 6-line tail; the confirmation with the lower-case footer is recognised and never ready; the merged answer completes Copy then Continue on the lower-case screens; a headline with any other footer or none is never ready and gets no key; a headline scrolled up under a ready prompt and a sentence quoting it do not block a ready pane; the folder-trust dialog is not mistaken for it.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable (a text test in server code).
