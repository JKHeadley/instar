# Independent second-pass review: correction-spread-gate (CMT-2298)

Read: diff vs origin/main, CorrectionLedger.distinctCounts, both analyzer call sites, ConfigDefaults, tests, upgrade docs. tsc clean; tests not run (lane booked).

## Verdict: Concur with the review, with one concern raised

The gate logic is correct. `distinctTopics` passes through the same provenance filter as support:
`distinctCounts()` (CorrectionLedger.ts:707-717) computes every aggregate, including
`COUNT(DISTINCT o.topic_id)`, under one `WHERE ... o.deterministic_weight >= ?`. A low-weight or
LLM-only record cannot add a topic. `COUNT(DISTINCT)` skips NULL, so records with no topic id never
add diversity; they only make the spread path harder to reach. The day and session prongs still
apply to both paths. Infra-gap is unchanged.

Concern raised: the spread path quietly undercuts an operator who raised `minSupport`.
- Where: CorrectionAnalyzer.ts:226-229 and routes.ts:38280.
- Scenario: an operator raised `monitoring.correctionLearning.minSupport` to 6 to make learning stricter.
  After this change, `spreadOk` admits a preference at 3 because `minSupportPreferenceSpread` defaults to 3
  on its own, whatever `minSupport` is set to.
- Consequence: the setting they changed no longer sets the bar for preferences, and nothing tells them.
  The documents say "the four-repeat path is unchanged" and only mention tuning through the new field.
- Fix (small): default the spread support to `Math.min(3, minSupport)` when the field is unset, or say in
  the release note that raising `minSupport` no longer tightens preferences without also raising
  `minSupportPreferenceSpread`. Low risk today: ConfigDefaults ships `minSupport: 4`, and the reviewed
  ledger shows no override.

## Poison resistance
No regression found. The spread path needs one fewer weighted occurrence, but adds a 2-topic
requirement; the days, sessions and weight floors all still apply. The low-weight test discriminates: without
the weight filter on topics, its weight-1 rows (same dedupeKey, topics 50-52) would give 4 topics and cross.

## Tests
All six new cases fail for the intended reason only. Checked: the "crosses" seed gives topics {1,2},
sessions {1,2}, days {01,02}; the single-day case fails only on days; the infra-gap case has days 3 and
support 3, so it fails only because the spread path is withheld. No case passes for the wrong reason.

## Minor notes
1. Side-effects §5 says `GET /corrections/groups` has "its verdict display match" POST /corrections/analyze.
   That route (routes.ts:37804-37821) only calls `groups()`. It never calls `analyze()` and shows no verdicts,
   so the gate change does not affect it. Reword. (Separately, and older than this change: it builds the
   analyzer with `undefined` gates, so it ignores configured `windowDays` and `similarityThreshold`.)
2. ConfigDefaults.ts:723 lists the sibling gate fields but not the two new ones. The inline `?? 3` / `?? 2`
   defaults (analyzer and route) are coherent, so this is cosmetic. Adding them would make the settings
   discoverable in config.json the way the siblings are.
3. The other callers (CorrectionLoopDriver, JevCorrectionGrouping and wiring-integrity tests,
   scripts/correction-promotion-corpus-replay.mjs) use DEFAULT_CORRECTION_GATES, which now include the
   spread path. I grepped their seeds: every preference seed uses a single `topicId: 1`, so the spread path
   cannot fire in them and none of their expectations change. Their coverage of the spread path is
   therefore zero; it is covered only by the new analyzer cases.
4. The replay numbers (0 to 1 crossed, 176 clusters) are the author's. I did not reproduce them.

## Author response

- Concern (operator-raised minSupport undercut): fixed. `minSupportPreferenceSpread` unset now means `max(3, minSupport - 1)`; the route passes the configured value or nothing. Test: "a raised minSupport raises the spread bar with it" (minSupport 6, 3 spread repeats: no cross).
- Minor 1: section 5 sentence about `GET /corrections/groups` corrected.
- Minor 2: left as inline defaults (the same pattern the route already uses for the sibling fields' fallbacks); the release note names both settings.

## Round 2

Concur. The fix at CorrectionAnalyzer.ts:63 (`minSupportPreferenceSpread ?? Math.max(3, minSupport - 1)`), the route passing the configured value or undefined, and DEFAULT_CORRECTION_GATES no longer pinning 3 close the concern. The new test "a raised minSupport raises the spread bar with it" discriminates: with minSupport 6 the spread bar is 5, so 3 repeats do not cross, whereas the old fixed 3 would have crossed. Section 5 is corrected and tsc is clean. Nit: side-effects §Summary still says "6 new cases"; there are now 7.
