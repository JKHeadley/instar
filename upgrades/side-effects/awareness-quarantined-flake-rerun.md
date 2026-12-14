# Side-Effects Review — The flaky-retry awareness note says a quarantined test is still re-run alone

**Version / slug:** `awareness-quarantined-flake-rerun`

**Change class:** correction — corrects: observed: src/data/awareness/local-verify-named-flake-retry.md says "Quarantine refuses automatic recovery for the named test", but the verifier re-runs a quarantined test alone like any other since main adc2966c (2026-12-10; orchestrator.ts, the named-flake-retry block); an agent reading the note would wrongly tell its person that a quarantined flaky test can never be rescued (found by Project Momentum, 13 Dec 2026) — surface: one sentence of one awareness note

## What changes
- `src/data/awareness/local-verify-named-flake-retry.md`: the last sentence now says a quarantined test is still re-run alone, and that its quarantine row, audit event and owner stay. No code changes.

## Decision-point inventory
- None. Text only.

## 1. Over-block
None.

## 2. Under-block
None.

## 3. Level-of-abstraction fit
The note is where agents learn this behaviour; the code comment beside the retry already says the same.

## 4. Signal vs authority compliance
Text an agent reads; it decides nothing.

## 5. Interactions
None: no test reads this sentence.

## 6. External surfaces
Agents that load awareness notes read the corrected sentence.

## 7. Multi-machine posture
Same on every machine.

## 8. Rollback cost
Revert one sentence.

## Self-action
unbounded-self-action: n/a. Text only.

## Evidence
orchestrator.ts on main (the named-flake-retry block): "A quarantined test is re-run alone like any other: refusing it made a test that only fails under load a certain red for every run for 7 days (main adc2966c, 2026-12-10)."

## Seen before

Searched: awareness note | stale behaviour sentence (records on main, 2026-12-13)
Found: none found for this note
Differs: first correction of this note since the behaviour changed on 10 Dec.

## Second-pass review

**Reviewer:** One Decision Card, an independent session that wrote none of this change, 13 Dec 2026 15:38 PT: CONCUR: the corrected sentence matches orchestrator.ts on 04e876f3 (quarantined tests are re-run like any other; the refusal reasons are history-unavailable, lane-exit and budget); docs-only.
