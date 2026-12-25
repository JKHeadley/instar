A fresh documentation-only correction carries three owner-action rules into the current design standard without publishing the private November screen review or screenshot list.

**Change class:** correction — corrects: observed: on 26 November 2026, in the earlier proposal for the design standard, owner-action cards could omit the decision or step, offer work that was not the owner's open decision or step, or make a button promise a result it did not perform — surface: design standard and owner-card feedback record

## Three questions

**What changes?** DS-ACTION-9 explains why an owner is being asked and what the main button will do. DS-ACTION-10 limits owner asks to a current unanswered decision or step belonging to that owner. DS-ACTION-11 binds the button to the exact item and revision and requires a fresh review for stale or replaced items.

**Why this smallest change?** The design standard and its privacy-safe feedback record are the smallest durable places to state these rules. No renderer, card writer or action handler is changed here.

**What is left out?** The raw November review and screenshot list remain in private files. No new card was observed in the last seven days. No single attributable owner message for these three rules was found in the current attribution records, so this package describes the prior design-standard proposal as its source rather than presenting an unverified quote as owner feedback.

## 1. Over-block

The rules add no blocking program behavior. They define what an owner-action card must say and when it may be actionable. A renderer or handler can implement the checks later.

## 2. Under-block

Older cards or surfaces can still violate the rules until their renderer, card-writing guidance and action handlers adopt them. A decision or step with no owner action remains status information.

## 3. Level-of-abstraction fit

The design standard records the user-facing rule, and the feedback entry records the diagnosis and checks. Implementation remains with the owning surfaces.

## 7. Multi-machine posture

The rules apply to every surface and machine that presents owner-action cards. The package adds no machine-local state and makes no claim about cross-machine execution.

## Seen before

The earlier proposal carried three owner-card rules together with a raw Mac review and a screenshot path list. The current standard already uses DS-ACTION-8 for native context actions, so these owner-card rules receive the next three free rule numbers. The existing DF-0002 entry on current main is a different diagnosis, so this record uses DF-0017 to keep feedback identifiers unique.

## Constitution check

One run on the final text checked 112 standards at 22:03 Pacific on 24 December 2026. It found one advisory Judgment Within Floors point. That point said DS-ACTION-10 allowed owner asks only for a current unanswered decision. The wording now says **decision or step** throughout the rule, feedback entry and record, which answers that point while preserving the owner boundary.

## Rollback

Revert this documentation commit. No program, route, setting or stored data changes.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
