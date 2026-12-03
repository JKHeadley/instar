# Side-Effects Review — release-note fragment for the Needs-you replay route

Tier 1, documentation only. One new file, `upgrades/next/needs-you-replay-route.md`, on top of commit a23341b6. That commit added the read-only replay route, reviewed in `upgrades/side-effects/needs-you-replay-route.md`. Its push was refused by the pre-push gate because it had no release-note fragment. Without one, publish skips the release, so the route would merge but never ship.

## Summary of the change

The fragment describes the route in the standard four sections: What Changed, What to Tell Your User, Summary of New Capabilities and Evidence. It adds no code and changes no behaviour.

## Decision-point inventory

None. Documentation only.

## 1. Over-block

No issue identified: nothing blocks anything.

## 2. Under-block

No issue identified: no runtime surface.

## 3. Level-of-abstraction fit

The fragment is the release pipeline's own input for this change. Without it, publish skips the release.

## 4. Signal vs authority compliance

Not applicable: no decision logic.

## 5. Interactions

The release assembler folds the fragment into the next version's notes. `check-release-fragment.mjs` passes on it.

## 6. External surfaces

The next release's notes gain this entry. It tells users that nothing on their list changes.

## 6b. Operator-surface quality

The "What to Tell Your User" section is plain and short.

## 6c. Delight the user

Not applicable.

## 7. Multi-machine posture

Not applicable: no runtime state.

## 8. Rollback cost

Revert the file.

## Conclusion

A documentation-only commit that lets the reviewed route ship.

## Second-pass review (if required)

Not required by tier. All the same, a fresh independent reviewer subagent read the fragment against the committed code and gave its verdict at 22:57 PT on 2 Dec: **CONCUR**. It checked:
- the placements;
- the summary fields;
- that the route is bearer only and read only;
- the redaction;
- the unit test count of 10.

It also noted two optional wording points, which were left as they are so that the fragment stays exactly as reviewed. The 190-test receipt is the M5 run of 21:35 on code tree c34837b1.

## Evidence pointers

- `node scripts/check-release-fragment.mjs upgrades/next/needs-you-replay-route.md`: PASS.
- The pre-push gate's release-fragment check is what refused the earlier push.

## Class-Closure Declaration (display-only mirror)

No class declared: no self-action, loop or notification surface is touched.
