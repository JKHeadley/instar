# Side-Effects Review — The planned-ACT cases of graph-default-peers move to their own file

**Version / slug:** `graph-default-peers-split`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: observed: graph-default-peers took a median 76 s (73 to 85 s) in the Studio full runs after 14:32 PT on 11 Dec, 12 cases each building a pair of real peers one after another, the three planned-ACT cases heaviest — surface: tests/integration/graph-default-peers.test.ts (tests only)`

This is a Tier 1 change: tests only, reversible by a revert.

## Summary of the change

tests/integration/graph-default-peers.test.ts keeps nine cases; the new tests/integration/graph-native-planned-act.test.ts holds the planned-ACT helper and its three cases. The file's setup (imports, cleanup hooks, fixture, describe with its timeout) is copied unchanged; each file uses its own temporary evidence folder by default, and the moved helper now names its two evidence files per case (owned-transition-phase-<case>.jsonl, owned-local-restore-probe-scope-<case>.json), so the opt-in shared INSTAR_TEST_EVIDENCE_DIR keeps every case's evidence when the files run in parallel (Scaling's review, 8281ce3f and 95404e28).

## Decision-point inventory

- None.

## 1. Over-block

None.

## 2. Under-block

None: the same 12 cases, each once, with the same skip conditions.

## 3. Level-of-abstraction fit

Every case builds its own pair of real peers, so setup is not shareable; the time is real work (custody crypto, loopback HTTP, reconcile passes that end on commit). A split is the change.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: tests only.

## 4b. Judgment-point check

None added.

## 5. Interactions

On Linux two of the three moved cases are skipped by their existing conditions, so the new file runs one case there. The file's last recorded failure (29 Nov) was the background-sync race fixed on 5 Dec.

## 6. External surfaces

None.

## 7. Multi-machine posture

Identical on every machine.

## 8. Rollback cost

Revert the commit.

## Conclusion

The same 12 cases in two files the test line can run in parallel.

## Screen

run-589 (Mini, 11 Dec evening): GREEN-FOCUSED, tsc 0, lint 0; graph-native-planned-act 25.7 s (Turns 1ec2309f).

## Second-pass review

**Reviewer:** Scaling the Test Line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message 9afa3da3-20ed-4384-b692-3e02ca6600fb, harm-only, one round: "CONCUR on exact tree 5d8cc3e5ade176157b2db24c2b8d85f484cb4a29. The three nonemptyAct cases now write distinct plain, restore, and restore-negative trace names; the restore probe-scope JSON is also distinct per restore case. ..."
