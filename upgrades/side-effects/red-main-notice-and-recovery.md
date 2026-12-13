# Side effects: red-main-notice-and-recovery (train group carrier)

This change adds no code. It is the carrier record for a stacked train group: several already-reviewed pull requests, each merged unchanged onto main and landed together so the line runs one full check instead of one per change.

## Members

- #4508, Local Verify main-red notice car.
- Red-main recovery car: the main-red hold lifts on the landed repair (Chief b9a0d6c3).

## What changes for users

Nothing beyond what each member already describes in its own side-effects file.

## Interaction between members

Checked by a reviewer who wrote none of the members: each stacked commit equals its pull request's own change, differing only where main moved underneath; shared files were read for interactions.

## Class-Closure Declaration

No new class: this record adds no code; each member carries its own declarations.

## Fix after the merged run (9 Dec 23:08 PT)
The M5 run of #4519 on main 85536309 failed two tests in tests/unit/localVerify/mainRedHoldService.test.ts. The notice car also clears the 'local-verify:main-red' row when main goes green, and those tests expected only the hold row to be cleared. The behaviour is intended, so the tests changed: each now checks the hold row alone, and that the notice row closed once. Both cars ride as one tree on main 85536309.

## Screen

Turns screen run-444 on 739ad89e (Mini, 9 Dec 23:15 PT), all 94 files in tests/unit/localVerify plus local-verify-main-red-notice, the whole-src list and rule files (219 unit files): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none; real-Chrome 0.' tsc 0, lint 0. Earlier screens run-422 (notice car) and run-434 (recovery car) were green on old main 2cbdf10d.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message fa2c56aa, harm-only, one round: "CONCUR — test-only change. The hold-row assertions remain exact after filtering by key, and each test now separately verifies the notice row closes once; I found no named real harm."
