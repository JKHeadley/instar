<!-- internal-only -->

## What Changed

The pre-push check now always runs a short named list of "rule tests": tests
that check a rule about the whole repository (a recorded count of silent
fallbacks, feature-ladder coverage, release-note sections, write-domain
conformance) instead of testing code a change imports. The import-based smoke
tier could never select them, and four of them failed 45 full verification
runs in nine days. The list lives in `tests/rule-tests.json`; the runner is
`scripts/pre-push-rule-tests.mjs`; `scripts/rule-test-candidates.mjs` ranks
which test files keep failing pull requests so the list can be kept current.

## Evidence

Run journal on the lead test machine, 21 to 29 November 2026, 523 pull-request
run records: `tests/unit/no-silent-fallbacks.test.ts` failed 20 runs on 19
pull requests, `tests/unit/feature-ladders-coverage.test.ts` 16 on 16,
`tests/unit/feature-delivery-completeness.test.ts` 5 on 5,
`tests/unit/write-domain-conformance-ratchet.test.ts` 4 on 4. Measured run
time of the first two: 0.36 s and 0.18 s. New unit tests:
`tests/unit/pre-push-rule-tests.test.ts`.
