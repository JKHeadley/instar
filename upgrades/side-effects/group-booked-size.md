# Side-Effects Review — Capacity for a Booked Helper

**Version / slug:** `group-booked-size`
**Change class:** correction — corrects: observed: the full suite size floor excludes a booked worker from its split assignment — surface: local verification worker selection

## What this composition holds

One split run required a temporary machine-wide override. Otherwise the size floor for the entire suite kept a smaller computer from running its assigned files.

## Decision points

The coordinator keeps only its designated helper in the candidate list when the full suite size check fails and the existing capacity reading shows room. That permits a status check. The opening still requires two distinct workers, a current booking on the helper and a qualified leader. The final capacity check applies the exception only to a dependent change in the train. The existing booking and reservation checks still precede dispatch.

## Self-action

While the activation is loaded the coordinator can poll the helper even without a booking. This grants no ordinary work. The worker still compares the request with its own booking. No setting is written and no rental is ordered.

## Class-Closure Declaration

The capacity signal requires a known size below the floor and measured headroom. A refusal by the machine, missing capacity, a busy processor or memory pressure cannot supply that signal. The ordinary full suite rules stay in place.

## Signal vs authority

Spare capacity only qualifies the machine for consideration. A matching activation, permission, paired worker keys, booking and ordered reservation authorize the assignment.

## Multi-machine posture

The coordinator makes this decision. The verifier fingerprint changes, so update the coordinator and both workers together. The wire format stays the same.

## Team posture

Only the existing queue manager can offer a job to the designated helper. No new person gains access to booking information or results. Sharing defaults stay unchanged.

## Rollback cost

Restore the previous matching verifier on all three machines. A small helper will again need the temporary setting. There is no stored change to undo.

## Related work

The separate change to retire a signed rental error concerns completion. This change affects selection before dispatch.

## Second-pass review

**simplestRobustRoute** Reuse the existing size and headroom decision at the three places that filter workers. This avoids changing global placement, adding a second capacity rule or widening ordinary work.

**Reviewer:** Ladder Operations reviewed the code and test patch f4648c55 against 003fec91. The review confirmed that the worker must have a live booking and a matching leader before dispatch.

## Constitutional review

The review asked whether an independent split could use the same rule. The receiving worker currently accepts a rental only with a two-change train. An independent request would fail that check. The change stays within the existing booking contract.
