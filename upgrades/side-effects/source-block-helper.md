# Side-Effects Review — tests read source by braces, not by a character count

**Version / slug:** `source-block-helper`
**Date:** `2026-12-09`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** Increasing Throughput (echo-increasing-throughput), CONCUR (8088fd5e)

## Summary of the change

Many wiring tests take `src.slice(at, at + N)` after a marker and assert on that window. An edit that adds lines before the asserted text pushes it out of the window, so a correct change fails the full run. On 9 Dec, `tests/e2e/planned-restart-keeps-lead-boot-path.test.ts:312-313` read 1500 characters of the restart block in `src/commands/server.ts`. A 9-line sender check at the top of that block failed two full runs (#4460, #4466: 86 worker-minutes). #4477 moved the production code; the test stayed fragile.

New `tests/helpers/sourceBlock.ts`: `blockFrom(src, marker)` reads from the marker to the brace that closes the first block after it, and `restOfBlock(src, marker)` reads to the end of the enclosing block. Both skip strings, template literals and comments, and throw when the marker is missing. `tests/unit/sourceBlock.test.ts` covers them (4 cases). The planned-restart e2e replaces its 5 fixed windows (+8000, +6000, +2500, +1500 twice) with the helpers. Tests only; no product code.

## Decision-point inventory

None.

## 1. Over-block

A marker the helper cannot find throws, where the old code sliced from index -1. That is louder, and correct.

## 2. Under-block

A whole block is wider than the old window, so a `toContain` assertion could match text later in the same block. Checked against main's source: each asserted string sits in the intended block, and the ordering checks (announce before publish) still compare first occurrences inside the one function. A regex literal containing a brace would miscount; none of the 8 files read here has one near a marker.

## 3. Level-of-abstraction fit

A shared test helper, beside the other tests/helpers.

## 4. Signal vs authority compliance

Not applicable: no authority is involved.

## 4b. Judgment-point check

No judgment point.

## 5. Interactions

There is deliberately no ratchet: a ceiling on window count would fail other open PRs that add one. 205 window sites remain in 97 other test files on main; converting them is a follow-up (Fri 11 Dec).

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable: tests.

## 8. Rollback cost

Revert the commit. No state.

## Screen

Turns c2e597e3: GREEN-FOCUSED on the Mini, 08:32-08:33, merged with main 5752e812. Unit 185/185 (the three changed files plus the 8 rule files), e2e 10/10 (planned-restart-keeps-lead-boot-path), tsc rc=0, lint rc=0.

## Class-Closure Declaration

The class is "a wiring test asserts on a fixed character window of source, so an unrelated edit inside the block fails it". This change gives the class its replacement and closes the member that cost two full runs. Remaining members: 205 sites in 97 test files on main, listed by count in the Small Failures handoff fixed-slice-tests.md, due Fri 11 Dec.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 8088fd5e, harm-only, one round: "the production-wiring assertions now follow block boundaries instead of fixed character windows, so longer functions no longer cause false failures."
