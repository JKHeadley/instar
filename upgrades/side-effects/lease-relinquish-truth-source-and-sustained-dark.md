# Side-Effects Review — the lease is not given up when there is no poll record to judge, and a dark speaker owner must stay dark before others speak

**Version / slug:** `lease-relinquish-truth-source-and-sustained-dark`
**Date:** `2026-12-13`
**Author:** `Gap Fixes Go Live (echo)`
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: observed: the zombie-relinquish evaluator read a missing lifeline poll record (or poll-follows-lease off) as a wedged poller and counted toward giving up the lease, and under owner-liveness enforce one dark check of a speaker owner let another machine take the voice — surface: MultiMachineCoordinator zombie relinquish and SpeakerElection owner liveness

## Summary of the change

These are items 5 and 9 of the 8 Dec gap-fix fixes car, which never landed. They are rebuilt here on current main. Both make a machine slower to give something up on thin evidence.

- `src/core/MultiMachineCoordinator.ts` (item 5): the evaluator returns `skipped: 'no-poll-truth-source'` and resets its streak when poll-follows-lease is off or `lifeline-poll-active.json` is absent. Before, that case was judged as wedged. With the record present and the feature on, it judges exactly as before. Comments that called two fixed values "refinements still to plumb" now say why the values are correct: fetch and serve are one inline loop, and attempt-based signals stay fresh in an outage. No behaviour changes there.
- `src/monitoring/SpeakerElection.ts` (item 9): under enforce, a dark owner falls through to the other rules only after `sustainedDarkChecks` consecutive dark checks (default 3) spanning the dwell window. A live check resets the count, including a live reading taken while an earlier verdict is held in its dwell window (the held verdict still stands). The streak map is capped at 512 entries; a reset only delays a fall-through. In observe mode (the default) nothing changes: the dark owner keeps the voice and is only measured.
- Tests:
  - `tests/unit/MultiMachineCoordinator-zombieRelinquishTruthSource.test.ts`: two tests where it now skips (feature off with a stale file, and the file never written), and one where it must still judge (file present, feature on).
  - `tests/unit/SpeakerElection.test.ts`: one or two dark checks keep the owner, and a live check resets. A live reading inside a dwell hold also resets, checked for both a placement owner and a stamp owner on Machine Stewardship's timeline (dark at 0 s and 61 s, live at 90 s, dark at 122 s: still silent). A sustained-dark placement owner and a sustained-dark stamp owner each still fall through, with exactly one machine speaking.

## Seen before

Searched: zombie relinquish gives up lease when poll truth file absent | speaker election dark owner falls through on one check | lease relinquish wedged false positive (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-13 ruling the Chief ruling log (recheck: the 8 Dec fixes car never landed); 2026-06-23 memory mesh-lease-tick-wedge-rootcause.md (the lease tick wedged by a flaky peer); 2026-06-26 memory f6-degradation-is-an-event-design.md (unrelated); 2026-12-13 ruling the Chief ruling log (helper ruling, unrelated)
Differs: the June root cause was the lease tick itself wedging on a slow peer; this change is about reading a missing record as a wedge. The two are different inputs to the same lease. The 13 Dec recheck found these items unshipped; this is the rebuild.

## Decision-point inventory

- Zombie relinquish: no evidence source is now an explicit skip (unknown is not wedged). That is the conservative direction: keep the lease.
- Speaker owner liveness under enforce: a fall-through needs sustained evidence. Observe mode is unchanged.

## 1. Over-block

A truly wedged poller on a machine whose lifeline never wrote the poll record is no longer relinquished by this evaluator. Other lease paths (expiry, peer takeover) still apply.

## 2. Under-block

A speaker owner that is really gone keeps the voice for about three checks across the dwell window before another machine speaks. That is a short delay in exchange for no flapping.

## 3. Level of abstraction

Both are at the evaluator that makes the decision.

## 4. Signal vs authority

Both narrow existing authorities (giving up a lease, taking the voice); neither adds one.

## 5. Interactions

The relinquish streak resets on a skip, so a later real wedge starts counting from zero. The speaker streak is in-process; a restart resets it, which only delays a fall-through.

## 6. External surfaces

None visible to people. Fewer lease hand-offs and fewer voice changes on thin evidence.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface changes.

## 6c. Delight the user (Delight the User standard)

No page, text or layout changes, so there are no screenshots.

## 7. Multi-machine posture

These are multi-machine decisions by nature. Each machine decides from its own view, and the rules are identical on every machine. No state is added that must replicate.

## 8. Rollback cost

One revert. No data migration.

## Second-pass review

**Reviewer:** Machine Stewardship, an independent session that wrote none of this change, 13 Dec 2026 12:43 PT, static review: item 5 CONCUR. Item 9 HOLD on the first tree (0738f2b6). A dwell-hold returned before the live-owner reset, so a live reading during a hold was lost, and a later single dark check could count as the third miss and give two machines the voice. Fixed: the dwell path resets the streak of any owner it reads live, with a test of its exact timeline for placement and stamp. Delta read on ff54fb1a, 13 Dec 2026 12:45 PT: CONCUR on items 5 and 9. At 90 s the held verdict stands and the live owner's misses clear; at 122 s the lease holder sees one new miss and stays silent; git diff --check passed (static review; execution on the Mini).
