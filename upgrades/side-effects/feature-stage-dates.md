# Comparing the first plan with the result

**Change class:** enhancement — the existing board already holds review dates and the number of postponements.

## 1. Over-block

No action is blocked. A missing completion day leaves the comparison blank on the collapsed row. The opened row identifies the missing evidence.

## 1b. Simplest robust route

- Keep the first target per stage in the existing history pass. This preserves earlier stages when the current target changes.
- Carry the explicit completion date and freshness through the existing peer response. This prevents a copied review from creating a result.
- Use the shared console model for both pages. Calendar arithmetic avoids daylight saving errors.

## 2. Under-block

History is bounded to the retained reviews. A plan outside that window can be missing. A review author can still enter an incorrect date. The board rejects impossible and future completion days.

## 3. Level of abstraction

The server groups review facts once. The page formats the dates and difference. No new storage service is needed.

## 4. Signal and authority

The difference is a display signal. It changes no decision about rollout, readiness, access or user messages. The existing review owns the verdict.

## 4b. Judgment

The review author identifies the evidence for the actual date. A date calculation cannot judge feature quality.

## 5. Interactions

The existing headline, review deadline and postponement count keep their meanings. A shipping date or a setting change alone cannot establish completion of a later goal.

## 6. External surfaces

The existing authenticated read returns optional additional review fields and per-stage dates. No write route or outside call is added.

## 6b. Operator surface

A short timing label appears before expansion. Exact dates appear on tap with years. The same words are available without relying on color.

## 6c. Clarity

An observed result without an exact completion day is labelled separately.

## 7. Multiple machines

Older peers can omit the new fields. Their missing dates stay unknown. Existing review selection and machine identities are unchanged.

## 8. Rollback

Revert the change to restore the previous display. The original reviews and existing deadline fields remain usable.
