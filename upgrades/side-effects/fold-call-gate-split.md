# Side-Effects Review — The fold-call isolation gate test is split across three files

**Version / slug:** `fold-call-gate-split`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: observed: fold-call-isolation-gate took 185 to 191 s in every one of 22 Studio full runs on 11 Dec, about 12 real CLI launches in one file, so no lane part holding it could finish faster — surface: tests/integration/fold-call-isolation-gate.test.ts (tests only)`

This is a Tier 1 change: tests only, reversible by a revert.

## Summary of the change

The body of tests/integration/fold-call-isolation-gate.test.ts moves into `defineFoldCallIsolationGate(inputs)` in tests/integration/foldCallIsolationGateHarness.ts (not a .test file, so it is never collected on its own). Three test files call it: plugins; hooks and apiKeyHelper; env and claudeMd. Each file starts its own capture server and temporary folder in beforeAll, as the single file did.

The old file ended with one test comparing LEAKING_HOME_INPUTS with the set of inputs measured to leak across all five tests, which cannot run across files. Each input's test now asserts that its own membership in LEAKING_HOME_INPUTS equals whether it was measured to leak, and that it is not listed in UNPROVEN_HOME_INPUTS. Across the five inputs this is the same check, because HomeSettingsInput allows only those five. The harness also names which file proves which input (FOLD_GATE_FILE_INPUTS). A compile-time check fails tsc if an input is added to HomeSettingsInput without a file, and an inventory test in fold-call-isolation-gate.test.ts (it runs with or without a CLI) fails if an input is assigned twice, if LEAKING_HOME_INPUTS names an input no file measures, or if UNPROVEN_HOME_INPUTS names one that has a positive control.

## Decision-point inventory

- None in product code.

## 1. Over-block

None.

## 2. Under-block

None. The old whole-set equality also failed if LEAKING_HOME_INPUTS gained an input outside the tested five. That is kept: a new HomeSettingsInput without a gate file fails tsc, and a LEAKING entry that no file measures fails the inventory test (Scaling's review, 88d18153).

## 3. Level-of-abstraction fit

The proof stays in one place (the harness); the three test files only choose inputs.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: tests only.

## 4b. Judgment-point check

None added.

## 5. Interactions

In a single-process integration run (fileParallelism false) the three files run one after another, as before. In the local test line the parts can run them at once; on a heavily loaded machine more CLI launches run side by side, each under its unchanged 30 s launch limit. CI skips the gate where no claude binary is installed, as before. The three names do not contain one another, so the shard planner keeps them apart.

## 6. External surfaces

None. The CLI talks only to the local capture server.

## 7. Multi-machine posture

Identical on every machine.

## 8. Rollback cost

Revert the commit.

## Conclusion

The same five-input proof, in three files the test line can run in parallel.

## Screen

run-582 (Mini, ended 17:03 PT, 11 Dec): GREEN-FOCUSED, tsc 0, lint 0; the claude CLI was on PATH and every case ran, none skipped. fold-call-isolation-gate.test.ts 61.6 s, -settings 32.0 s, -capture 92.0 s (Turns e208596e).

## Second-pass review

**Reviewer:** Scaling the Test Line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message 9070ee5f-445f-4e3b-83e0-7a88700a0172, harm-only, one round: "CONCUR on car 51, exact tree 3f99d9c68622ed402c52d5b503f3b48382a18bdb on f1a45195. The new FOLD_GATE_FILE_INPUTS mapping is the single inventory used by all three test files. ... the runtime inventory rejects duplicate assignments and leak/unproven entries that lack measured inputs."
