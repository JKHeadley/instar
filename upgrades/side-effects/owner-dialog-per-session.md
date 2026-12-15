# Side-Effects Review — one account-owner screen answer per session

**Version / slug:** `owner-dialog-per-session`
**Date:** `2026-12-14`
**Author:** `Echo`
**Second-pass reviewer:** `Identity and security levels (non-author static read)`

**Change class:** correction — corrects: observed: 2026-12-14 a reproduction by the token pacing session (installed bytes) showed two readiness waits on one session answering its account-owner screen at once, and the second raised a false no-Enter-sent alarm — surface: the account-owner screen answer in SessionManager

## Summary of the change

`answerAccountOwnerDialogIfShown` kept its in-progress state per readiness wait. Two waits can watch one tmux session at once (the spawn wait of a resumed session and an inject wait), so both could answer the same screen. The second read the frames the first was moving through, ended unverified, and reported a false alarm; if the menu wraps, it could in principle pick a wrong row.

Now a set on the manager holds the tmux session name while an answer runs (`ownerDialogAnswering`), released in a finally. A second wait that finds the name held returns without counting an attempt and looks again on its next readiness check. The answer body is unchanged, moved into `answerAccountOwnerDialogOnce`.

## Decision-point inventory

- One answerer per session: invariant (a mutual-exclusion hold, no judgment).

## 1. Over-block

A wait that finds the hold returns and looks again within its own poll interval; the hold lasts one answer (bounded by the answer own re-read limit). A throw releases it.

## 2. Under-block

Two waits are still separate after the first answer ends: if the first gave up after pressing Enter, the second wait has its own state and could answer the lingering screen again on a later check. Not seen in the reproduction; named here.

## 3. Level-of-abstraction fit

The hold sits at the one entry point both waits call.

## 4. Signal vs authority compliance

No new signal or authority.

## 4b. Judgment-point check

None.

## 5. Interactions

- The injection sequencer busy check still runs first.
- No change to the screen recognition in accountOwnerDialog.ts (the open group change edits that file; this does not touch it).

## 6. External surfaces

None.

## 7. Multi-machine posture

machine-local-justification: hardware-bound-resource — the hold guards one tmux session on this machine.

## 8. Rollback cost

Revert the commit; no state written.

## Conclusion

A per-wait flag made per session, with a test of two concurrent answerers.

## Seen before

- Searched: main on 14 Dec for answerAccountOwnerDialogIfShown and its callers.
- Found: the 13 Dec retry change and the per-wait state shared across the two phases of one wait.
- Differs: that state covers one wait; this holds the answer across every wait on the session.

## Second-pass review (if required)

**Reviewer:** Identity and security levels session (non-author), static CONCUR on version 1, 14 Dec: the set is taken synchronously after the busy check and before the attempt count, a finally releases it on a thrown key send, and the other wait keeps its attempt budget; the stated residual about a later retry remains. The test note (handle the rejection on the inner promise before moving timers) is applied in version 2.

## Evidence pointers

- `tests/unit/session-manager-account-owner-dialog.test.ts`: two concurrent answers on one session give one key sequence, no alarm, and no counted attempt for the second; the hold is released after a throw; a hold on another session does not block.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable (server code).
