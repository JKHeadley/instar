- **Harm:** If a faulty version became the default for new installations, the release workflow refused to restore the previous version. People could keep getting the faulty version until a newer release was eligible.
- **Smallest change:** Add an optional back request to the release workflow. Record the previous version on each forward move so the workflow can restore exactly that version.
- **Left out on purpose:** Agents that already installed the newer version keep it. An older record that omits the previous version cannot support an undo. Removing the back input leaves ordinary forward requests available.

# Side-Effects Review — Group: the release team can undo the latest public update the same day

**Version / slug:** `group-undo-the-latest-public-update`

**Change class:** capability — ladder: not applicable: it changes only the release workflow, which a person starts by hand, and a revert takes it away

## Summary of the change

The workflow records both versions when it moves forward. A back request must match the previous version in the newest record. The undo record contains only the restored version, so another step back is unavailable.

## Composition

The single member is upgrades/side-effects/undo-the-latest-public-update.md, with its plain record upgrades/side-effects/undo-the-latest-public-update.eli16.md and its release fragment upgrades/next/undo-the-latest-public-update.md.

## Decision-point inventory

The newest record must agree with the registry and cannot be dated in the future. An undo requires the recorded previous version. A normal move still requires a newer version and an unused day.

## 1. Over-block

A deprecated previous release cannot be restored, even when the record names it.

## 2. Under-block

A move changes what the registry offers. Anyone who asks for the faulty version by number can still get it.

## 3. Level-of-abstraction fit

Simplest sound route: The workflow already reads the registry and the newest move. Keeping the previous version in that record avoids a second history.

## Framework generality

The same public tag applies across agent frameworks that follow it.

## 4. Signal and authority

The existing release account must start the workflow on the protected main branch. The workflow checks the package and its signatures before recording the move. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The release team decides when to request an undo. The script compares exact versions and dates. It does not decide whether a release is faulty.

## 5. Interactions

The workflow checks signatures, saves the move, updates the public tag and reads it back. The separate fleet tag stays in place.

## 6. External surfaces

The release workflow adds an optional back box beside the required version. The agent has no new page or setting.

## 6b. Operator-surface quality

The release form asks for an exact version. The optional back box explains which version can be restored. Leaving it unchecked requests an ordinary forward move.

## 6c. Delight the user

The release team can redirect new installations promptly. People using an agent have no new controls or settings to learn.

- Screenshots: no visible change — only the form of the release workflow on the code host gets one more box; no page of the agent changes.

## 7. Multi-machine posture

The registry holds the public tag. This workflow changes no installed copy on any computer.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The release team can limit further installations of a faulty release without building a replacement first. Without this change, the decision rejects the recorded previous version even on the day of the move. The check that spans midnight also expects the forward record to name both versions, while the old script returns only the tag name.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each request ends after a refusal or a single attempt to move the tag and a bounded check of the registry. It schedules no further move.

## Evidence pointers

tests/unit/promote-latest.test.ts. Without this change, the decision rejects the recorded previous version even on the day of the move. The check that spans midnight also expects the forward record to name both versions, while the old script returns only the tag name.

## Seen before

- **Searched:** The release workflow and its decision script.
- **Found:** The workflow already recorded the destination and checked it against the registry.
- **Difference:** Forward records now also retain the exact previous version.

## Constitution check

One completed run, 113 standards, 1 possible point, answered here. The checker used the title, harm, smallest change and story.

- **Must the person type a version the workflow already knows?** Yes, on purpose. An undo changes what every new installation gets. The person names the version they expect, and the workflow goes on only if its own record says the same. A wrong guess about the newest move then stops before anything changes. The refusal names the version that does not fit.

## Second-pass review

**Reviewer:** Identity and Security Levels, another session than the author.

**Verdict:** PASS on the code on 2 January 2027 (message cb5c2a0c).

1. The change equals the author's reviewed patch byte for byte, and the version without the repair adds only the tests.
2. An undo goes only to the version that the newest move names as its predecessor.
3. It has to be on the main branch before the first forward move, so that the record of that move names the earlier version.
4. Agents that already took the newer version stay on it. The papers name this limit.
5. The reviewer ran the offline checks of the script on the patch, not the full suites. The results stand in the evidence.
