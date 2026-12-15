# One dependent on the preferred peer

**Change class:** capability — ladder: dark: monitoring.localVerify.routineMainDispatch.allowPeerStackOnLocal

## Decision-point inventory

Stacked admission remembers the exact running local attempt and one child. Selection and final reservation check both heads, observed main, the active attempt and the selected peer. The restart pause counter considers each healthy peer separately.

## 1. Over-block

A restart loses the association. A second child or an older admission waits for ordinary scheduling.

## 2. Under-block

A cancellation or replacement before reservation prevents overlap. A late acceptance after reservation stays exclusive and provisional. The existing promotion proof still checks the landing.

## 3. Level-of-abstraction fit

The coordinator owns both the queue and the local attempt. No worker changes its decision.

## 4. Signal vs authority compliance

Placement grants no merge credit. Signed results still need independent promotion proof.

## 5. Interactions

On 14 December the publication gate measured review from live main and blocked stacked groups. This feature saves no group time until the gate and verifier agree on stacked review. No gate rule changes here.

## 6. External surfaces

The live routine dispatch policy reads an optional boolean. No endpoint, saved default or credential changes.

## 7. Multi-machine posture

Only the preferred configured peer may take this child. Existing health, lease, version, reservation and gap checks continue to apply.

## 8. Rollback cost

Set only allowPeerStackOnLocal to false to stop new placements. Keep routine dispatch enabled to retain its other restrictions. Allow reserved runs to finish.

## Seen before

- **Searched:** The stack-only dispatch record and the coordinator events for pull request 4719.
- **Found:** A booked gap sent the parent to the Studio and left the preferred machine idle after release.
- **Differs:** The new option permits one explicit dependent while retaining the ban on unrelated overlap.

## Self-action

No new retry, timer or persistent action is added.

## Second-pass review

**Reviewer:** Scaling the Test Line and Echo Identity and Security Levels, both non-authors.

Both concurred on 625a688e (8f95678d and 48c0bdbf) and on the pause accounting delta to 57fe0902 (c167075a and 8e5a6132). Turns ran the focused checks on the Mini, receipt tp-lp2-20261214, 289 passed with none pending.
