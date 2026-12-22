Safe Build Updates counted 20 of 38 green main checks since December 20 that the verifier declined as baselines because retry history was unknown.
Let an otherwise eligible full local check establish the baseline after a first retry, using the existing record of recent retries.
Keep recorded repeats and unreadable history blocked. Leave the separate commit lookup repair and all other credit rules out.

# Side-Effects Review — First Retry on a Local Main Check

**Version / slug:** `group-main-first-retry`
**Change class:** correction — corrects: observed: a full green main check was refused as a baseline when retry history was unknown — surface: local verification of main after restart

## What this composition holds

A full successful local check on the current main can establish the independent baseline after a first retry. A baseline is the dated local result that later credit decisions must reference. A retry still counts as a retry. It does not make the history complete.

## Decision points

Before writing the result, read the retry record when a local run reports retries. Retain unexpired file observations from a partial record. Reject a recorded repeat within the existing 24-hour window. Reject damaged or inaccessible history because it could conceal a repeat. Missing history has no recorded repeat. Preserve the existing checks for the current head, full lanes, machine, lease, verifier, policy, Node version and generation.

## Self-action

An accepted baseline uses the existing budget write. It does not request a confirmation run. An unsuccessful budget write creates no baseline. A known repeat invalidates the baseline as before.

## Signal vs authority

A missing record alone grants no credit. The successful local result and matching ownership establish the baseline. The verifier still checks each subsequent landing separately.

## Multi-machine posture

No peer result can establish this direct local baseline. The existing lease ownership and machine checks still apply. The change adds no settings, endpoints, or stored fields.

## Rollback cost

Revert the change and install matching verifier versions. Existing checks may again need a confirmation run when history is unknown.

## Related work

The late parent and signed landing rules in #4938 already distinguish missing history from a recorded repeat. This change applies that distinction only to direct local baseline admission. The separate late commit read patch remains outside this change.

## Second-pass review

**Reviewer:** Ladder Operations independently accepted the rule in 71edd5a1 and confirmed the scope in 808e83e9. Source review follows the sealed change.
