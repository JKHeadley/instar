# Side-Effects Review — Native hook enrollment test waits for the settled state

**Version / slug:** `native-hook-wait-for-ready`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: the native hook enrollment end-to-end test read the observer's state once while a background poll could be mid-read — surface: tests/e2e/telegram-origin-native-hook.test.ts only`

Tier 1, test-only change. Tests are authored but not run because the coordinator owns the test slots.

## Summary of the change

Two load-sensitive reads in the test are fixed. First, `observer.refresh('session')` returns the background poll's in-flight read when one is running, and that read may have started before the test appended its line, so the new line was not yet seen; the test now passes `{ catchUp: true }`, which waits for that read and then reads again. Second, each background read sets the session to `observation-refreshing` until it finishes, which hides the cached proof from both the installation check and the challenge route for that moment; the positive checks now wait for `ready` and for the 204 answer with the shared load-scaled `waitFor`. A repeated challenge request returns the same unexpired challenge, so waiting changes no state.

## Decision-point inventory

- Test refresh calls after each append — modify — read the appended line for certain.
- Positive `ready` and 204 assertions — modify — wait for the settled state instead of one read.

## 1. Over-block

None. No product code changes.

## 2. Under-block

The test still fails if the proof is never accepted: the wait times out with a clear message. The negative checks are now stronger, because each appended line is known to have been read before the test expects `unknown`.

## 3. Level-of-abstraction fit

The flicker is a property of the background poll that the test does not control, so the test waits for the state it needs rather than changing the poll's placeholder state, which keeps readers from seeing a half-updated parser.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — test-only; no signal or authority changes.

## 5. Interactions

The waits use `tests/helpers/setup.ts` `waitFor`, which scales with the shared load setting and is capped by the test timeout.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable; test-only.

## 8. Rollback cost

Revert the one test file and the two notes. No state or migration.

## Conclusion

The test now asserts on settled observer state, so a slow machine reaches the same verdict as an idle one.

## Screen

Mini, 03:54-03:57 PT 11 Dec alongside a full screen (Turns 21899aa1): tests/e2e/telegram-origin-native-hook.test.ts alone, 10 runs as two parallel waves of five, all rc=0 (Tests 2 passed each); tsc rc=0, lint rc=0.

## Second-pass review

**Reviewer:** echo-machine-stewardship (echo-machine-stewardship, a peer session, not the author's subagent). CONCUR, message af8533b9-1f47-4d0b-9905-c45d72b5e28e, harm-only, one round: "CONCUR on exact tree bde6bf11. catchUp waits for an in-flight refresh and then rereads; repeated challenge POSTs return the same unexpired challenge; a never-proved state still times out. The change keeps the negative checks and assertions and does not weaken what this test proves."
