A computer that read its own retirement still counted itself in the shared dashboard PIN limit.
It now saves zero when its registry explicitly records its removal.
Other computers keep their limits. There is no automatic redistribution, phone action or rollout.

# A retired computer gives up its share

**Change class:** correction — corrects: observed: the share calculation put a removed computer back into its own list — surface: dashboard sign-in from new browsers under the shared limit

## Summary of the change

Section 4 of docs/specs/pool-wide-pin-budget.md requires a computer that learns of its own retirement to save zero. No live incident is claimed.

## Decision-point inventory

The existing registry entry must show a revoked status or a revocation time for this computer. The next membership read applies the result. The existing cache can last five seconds.

## 1. Over-block

An absent entry, empty list, pending pairing, missing identity and unreadable registry retain their prior behavior. The existing unit case “never paired (no identity)” checks the full single-machine allowance. A removed neighbor alone cannot retire this computer.

## 1b. Simplest robust route

Use the existing membership reader and the existing two-copy writer. No new task or message is needed.

## 2. Under-block

A computer that has yet to see its own removal keeps its existing limit. No other machine receives more attempts. A failed write keeps zero in memory and retries on the next read that sees the removal. A restart before a successful save still depends on the registry.

## 3. Level-of-abstraction fit

The limit belongs in the share provider. The existing sign-in check already understands zero.

## 4. Signal vs authority compliance

Only the registry establishes retirement. Silence gives no authority.

## 4b. Judgment-point check

There is no new decision about who may remove a machine.

## 5. Interactions

Re-pairing in the same folder keeps zero. Erasing records would raise the allowance without agreement. Section 4 requires the pairing step to supply a new allocation. This change does not implement that step.

## 6. External surfaces

New browsers on the removed computer receive the existing attempt-limit response. The shared limit must be enabled.

## 6b. Operator-surface quality

Recognized browsers, local access and the paired phone remain available.

## 6c. Delight the user

No new prompt is added.

## 7. Multi-machine posture

Only this computer writes its own records. The others neither gain attempts nor wait for a reply.

## 8. Rollback cost

A revert restores the old calculation. It does not raise an already saved zero.

## Framework generality

The dashboard uses the same check with every conversation engine.

## Seen before

The previous test for another computer leaving already required the remaining computer to keep its share. This covers the computer being removed.

## Class-Closure Declaration

No new automatic action, loop or timer is introduced.

## Second-pass review

**Reviewer:** No Security Stalls

The independent reviewer confirmed the final code and control tests at 80e863fa and flagged the same-folder pairing consequence recorded above. The review was by reading.
## Constitution check

I checked the patch against section 4 of docs/specs/pool-wide-pin-budget.md, the owner recovery rule and the rule against granting authority from a signal. The registry makes the retirement decision. The shared limit follows that decision and never infers retirement from silence.

One consequence needs an explicit decision. Pairing again in the same folder retains zero. Restoring an allowance from local membership or deleting the two records would grant an increase without agreement. Neither is allowed. The approved pairing protocol must write the new allocation after the transfer. Until then the owner can use a recognized browser, the local computer or the paired phone. No rollout or settings change is part of this patch.

The completed constitution check covered 112 standards and returned no findings.

## Verification

On 24 December the old code failed exactly one case per tier on main. The machine kept ten attempts instead of zero, and both dashboard tests accepted the new browser. With the fix, 47 unit, 14 integration and 6 lifecycle tests passed in seven files. None were skipped.
