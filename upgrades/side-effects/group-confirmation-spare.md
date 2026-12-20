# One full peer check during local confirmation

**Change class:** correction — corrects: observed: a first failure can leave the reserved peer idle even with ordinary work queued — surface: the coordinator may offer one full check to the idle preferred peer during local confirmation when no repair is waiting

## What this composition holds

The coordinator can ask the preferred peer to run one previously queued pull request while repeating its own failed main check. The peer verifies the live base and runs the full selection. The signed result must cover all gating lanes for a pass. No publication, admission or landing rule changes.

## Decision points

The original failure, active local repeat and reservation must share a lease. Unknown files, a changed head, red health or an available repair defeat the exception. A repair arriving after dispatch may wait for one full run. An inherited failure could leave a failed pull request record.

## Self-action

unbounded-self-action: none. One offer per local first failure. The coordinator spends it before sending, including on refusal or lost acknowledgment.

## Signal vs authority

The saved failure describes the problem and any spent offer. Only a live grant from the first failure can authorize dispatch. A restart restores no grant.

## Multi-machine posture

Both ends require compatible verifier versions. Only the preferred peer with one ordinary slot qualifies. The peer request includes the full selection requirement. A stale base or unreadable branch prevents the peer from starting.

## Rollback cost

Drain active work and revert the standalone change through reviewed matching installs. Ordinary holds then apply. Existing evidence cannot grant another offer.

## Second-pass review

**Reviewer:** Ladder Operations

The reviewer identified missing file evidence and repairs revealed on refresh. The third draft requires both queued and refreshed evidence, defers newly identified repairs to ordinary selection and shows the active offer separately. Source review passed on 407d2855. Execution and exact types remain pending.

## Seen before

- **Searched:** The main health audit and peer journal for the seven days ending 2026-12-20, including first failures, repairs and idle time with work waiting.
- **Found:** On 2026-12-20 the preferred peer finished its run while another change was waiting and the coordinator was repeating its failed main check. The earlier idle episode in the peer journal had no queued work to start.
- **Differs:** Only a live confirmation with a known unrelated change can use the one offer. A lost reply spends it and a restart cannot create another.

The coordinator already keeps ordinary work on a preferred peer and pins the second check to the failed main commit. The new decision belongs at peer reservation. The local scheduler and the periodic landing job retain their existing rules.

## Agent awareness

The existing queue status describes the offer. No new operator command, setting, permission or route is introduced.

## Failure and recovery

The grant is local and disappears on restart or lease transfer. Spent evidence remains with the recorded main failure. A failed write prevents sending. A green main clears the failure. The next ordinary run still follows the regular admission checks.
