- **Harm:** An agent that runs on several computers checks whether they are set up alike. For the sharing of error reviews that check used another rule than the sharing itself. A computer that shares could be reported as off or as only practising: a difference that does not exist, or a real one that stays hidden.
- **Smallest change:** The check now asks the same function that decides whether the sharing runs. It answers live, practice or off.
- **Left out on purpose:** The sharing itself, its settings and every other line of the check stay as they are. Nothing is switched on or off.

# Side-Effects Review — Group: the check between an agent's computers reports the sharing of error reviews as it is

**Version / slug:** `group-the-sharing-check-follows-the-sharing`

**Change class:** correction — corrects: observed: a second reading found that the comparison between computers resolved the sharing of error reviews by the development-agent rule, not by the rule of the sharing itself — surface: the coherence comparison between paired computers

## Summary of the change

resolveFlagValue gains a case for stateSync.classReview.enabled that calls resolveStateSyncStores, the function that gates the sharing. Explicit preview reads as dry-run, a missing block or an explicit false as off.

## Composition

The single member is upgrades/side-effects/the-sharing-check-follows-the-sharing.md, with its plain record upgrades/side-effects/the-sharing-check-follows-the-sharing.eli16.md and its release fragment upgrades/next/the-sharing-check-follows-the-sharing.md.

## Decision-point inventory

Live when the function that gates the sharing says enabled. Practice when preview is set and sharing is not switched off. Otherwise off.

## 1. Over-block

None. Nothing is refused or held back.

## 2. Under-block

The check compares settings. It does not prove that reviews really arrived on the other computer.

## 3. Level-of-abstraction fit

Simplest sound route: The rule belongs to the function that gates the sharing; the check calls it instead of keeping a copy.

## Framework generality

The same for every agent framework.

## 4. Signal and authority

A report only. It changes no setting and starts no sharing. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Other features in the comparison keep their rules. The sharing is not touched.

## 6. External surfaces

No new route, setting, log line, message or screen element. One value in an existing report can change.

## 6b. Operator-surface quality

No page, card, form or message changes.

1. **Leads with its primary action:** no screen or control is added or changed.
2. **Raw internals as primary content:** none are shown to a person.
3. **Destructive actions de-emphasized:** no action or button is drawn.
4. **Plain language at phone width:** no new text appears on a screen.

**Agent proposes, operator approves:** unchanged. Nothing is switched on or off.

## 6c. Delight the user

Nobody is sent looking for a difference that is not there.

- Screenshots: no visible change to any page or control.

## 7. Multi-machine posture

Each computer describes its own settings with this rule, and the comparison sets those descriptions side by side. A computer on an older version still uses the older rule until it is updated, so a false difference can show between the two until then.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

One rule decides and reports, so the report can be trusted again for this feature. One planned case fails without the change, on its comparison: a computer that shares by default is not reported as live.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added.

## Evidence pointers

tests/unit/machine-coherence-manifest.test.ts. One planned case fails without the change, on its comparison: a computer that shares by default is not reported as live.

## Seen before

- **Searched:** the comparison between computers, the rule that gates the sharing, and the list of compared features.
- **Found:** the comparison already has own cases for features whose rule is not the development-agent one; the sharing of error reviews was missing among them.
- **Difference:** it now has its case and calls the existing function.

## Constitution check

One completed run, 113 standards, no possible point.

## Second-pass review

**Reviewer:** Agent Management, another session than the builder.

**Verdict:** PASS on the code on 2 January 2027 (message 3e63f4f7).

1. The comparison calls the function that gates the sharing, so there is one rule instead of two.
2. Preview, switched off and not set up are told apart, on ordinary and on development agents.
3. Nothing is switched on or off, and no other line of the comparison changes.
4. The reviewer read the source and did not run the tests. The results stand in the evidence.
