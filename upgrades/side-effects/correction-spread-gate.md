# Side-Effects Review — Correction learning: a preference said three times across conversations crosses

## Summary of the change

Tier 1: a reversible threshold change in the correction-learning recurrence gate (CMT-2298). Files: `src/monitoring/CorrectionAnalyzer.ts` (new optional gate fields `minSupportPreferenceSpread`, default one below `minSupport` (3 at the shipped 4, so an operator who raised `minSupport` is not undercut), and `minDistinctTopicsPreferenceSpread`, default 2; the preference verdict crosses on `(support ≥ minSupport OR (support ≥ spread support AND topics ≥ spread topics)) AND days ≥ 2 AND sessions ≥ 2`), `src/core/types.ts` (the two optional config fields), `src/server/routes.ts` (`POST /corrections/analyze` passes them with inline defaults), `tests/unit/CorrectionAnalyzer.test.ts` (7 new cases plus default pins). About 40 runtime lines and 60 test lines. Effort: no spec rounds (Tier 1), one design pass, a replay of the real ledger.

Why: on the Studio (Echo's lead machine) 187 open correction records produced 0 preferences. The 2026-11-26 hand run found the largest meaning group was 3, and Justin had repeated several of them. The commitment asked the owner to decide whether 3 occurrences across at least 2 days and 2 topics should cross, and whether the weekly analyzer job should be on. Decision: yes to both, as an additional path; the four-repeat path stays.

Replay (read-only copy of the Studio `correction-ledger.db` and its cached meaning verdicts, run through the real analyzer on this branch): old bar 0 crossed of 176 clusters; new bar 1 crossed — "high priority work should progress continuously in an autonomous session using Codex accounts" (3 qualifying repeats, 2 days, 3 sessions, 3 topics). The emoji-prefix group (3 repeats, all one day, one session, one topic) does not cross; it is already in Echo's standing instructions.

## Decision-point inventory

- The preference branch of `CorrectionAnalyzer.analyze()` — whether a cluster of user corrections becomes a learned preference. The infra-gap branch is untouched.

## 1. Over-block

None added; the change only admits more.

## 2. Under-block

Admits a preference at 3 repeats instead of 4. Guarded by: the code-determined provenance filter (only occurrences with deterministic weight at or above the threshold count, including toward topic diversity — tested), 2 distinct days, 2 distinct sessions, and now 2 distinct topics. A wrong preference is a signal injected at session start inside the `auto-learned-preference` envelope, which a real instruction or safety rule overrides, and it is removable. A single long argument in one thread cannot cross by the new path (one topic), nor can a burst on one day.

## 3. Level-of-abstraction fit

The threshold lives in the analyzer that owns the gate, configurable through the existing `monitoring.correctionLearning` block like its siblings. No parallel gate.

## 4. Signal vs authority compliance

Reference: `docs/signal-vs-authority.md`. The analyzer stays signal-only: it returns verdicts; the loop driver writes a preference, which is itself a signal (applied by default, never authoritative). No blocking authority is added.

## 4b. Judgment-point check (Judgment Within Floors standard)

The recurrence gate is a deliberate floor (poison resistance), not a judgement point; whether two records mean the same thing is already a judgement (Jev meaning grouping) feeding it. This change moves a floor number and adds an enumerable diversity prong.

## 5. Interactions

`GET /corrections/groups` only groups records and shows no verdicts, so it is unaffected. The loop driver routes a crossed preference exactly as before (preferences file, replication emitter if enabled). The Jev correction shadow and class review read records, not verdicts. No change to capture.

## 6. External surfaces

Two optional config fields; absent means 3 and 2. The verdict `reason` text now says "via spread" and lists topics. Learned preferences appear in `GET /preferences/session-context` and session-start context, as designed.

## 6b. Operator-surface quality

No operator surface changes. The release note explains it in plain words.

## 6c. Delight the user

The user stops having to make the same correction a fourth time.

## 7. Multi-machine posture (Cross-Machine Coherence)

Unchanged: the analyzer runs where `POST /corrections/analyze` is called (the weekly job on the awake machine), over that machine's ledger; learned preferences replicate through the existing preferences replicated store when it is on.

## 8. Rollback cost

Revert the commit, or set `minSupportPreferenceSpread` to 4 or more. A preference learned in the meantime stays in the preferences file until removed (one entry today).

## Operational follow-through

After this ships to the Studio: turn the weekly `correction-analyzer` job on there (it is off), run `POST /corrections/analyze` once, and report the result in topic 95267. Tracked on CMT-2298 <!-- tracked: CMT-2298 -->.

## Conclusion

Ship. The bar matched no real behaviour; the new path is narrower in spread than the old path and keeps every poison guard.

## Second-pass review (if required)

The change moves a gate threshold, so a second pass was run: see `upgrades/reviews/correction-spread-gate-independent.md`. Verdict: concur, with one concern (an operator-raised `minSupport` would have been undercut by a fixed spread value of 3), fixed by defaulting the spread value to one below `minSupport`, with a test; the wrong sentence about `GET /corrections/groups` in section 5 was corrected.

## Evidence pointers

- Replay output above (2026-12-03, analyzer on this branch, Studio ledger copy).
- `tests/unit/CorrectionAnalyzer.test.ts` — 22 tests, including the 7 new spread cases.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. This is a threshold decision on a gate that worked as written.
