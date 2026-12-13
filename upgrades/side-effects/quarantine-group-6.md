# Side-Effects Review — npm pack failures keep their cause

**Version / slug:** `quarantine-group-6`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: a failing npm pack in the smoke test's setup kept no cause — surface: the error text a failed npm pack produces in tests`

Tier 1, test-only change. Tests are authored but not run by the author, per the coordinator's direction.

## Summary of the change

`tests/helpers/npmPackJson.ts` builds its failure message through a new exported `packFailure`: exit status, signal and spawn error code first, then npm's first error line (bounded to 200 characters, so the verifier's 400-character record still names the cause), then the last 4000 characters of stderr and of stdout, with credential-looking values masked. The did-not-print-JSON message also carries the last 4000 characters of stdout. `tests/integration/npm-pack-json-helper.test.ts` gains one assertion on the existing broken-package case and three pure checks of `packFailure`.

## Decision-point inventory

- `npmPackJson` failure path — modify — richer error text; the throw itself is unchanged.

## 1. Over-block

None. The helper throws in exactly the cases it threw before; only the message differs.

## 2. Under-block

None. No assertion of the smoke test or the other callers changed.

## 3. Level-of-abstraction fit

The helper is the one place every npm pack test goes through, so the fix covers all four callers at once.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — test diagnostics only; nothing decides anything from this text.

## 5. Interactions

Callers: the smoke test, the package template shape test, the package completeness unit test and the helper test. The existing helper test regex on the command line still matches because the message still opens with the full npm command.

## 6. External surfaces

The kept text can reach run logs and the flaky ledger. It never includes the environment, and values after token, password, authorization or _auth keys are masked. npm's output does not carry registry tokens in normal operation; the masking guards the unusual case.

## 7. Multi-machine posture

Same on every verifier machine; no state.

## 8. Rollback cost

Revert the two test files.

## Conclusion

The next npm pack failure in the smoke test's setup will name its cause in the run record.

## Screen

Screen by Turns on this exact code tree: tests/integration/npm-pack-json-helper.test.ts, tests/integration/npm-pack-templates-smoke.test.ts, tests/integration/PostUpdateMigrator-packageTemplateShape.test.ts, tests/unit/package-completeness.test.ts, tests/e2e/threadline/pairing-invite-production-path.test.ts, lint and tsc.

## Second-pass review

**Reviewer:** echo-scaling-the-test-line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message 80eb4ac3-4212-432d-b9f9-a9f9d50ec67e, harm-only, one round: "The added URL-userinfo rule masks the username and password before the host while preserving the host/path; it complements the full Authorization-value, bare Bearer/Basic, and key-value rules. The sentinel test exercises the URL shape. No concrete remaining credential leak found in the revised mask chain."
