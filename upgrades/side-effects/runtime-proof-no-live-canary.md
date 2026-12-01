# Side-Effects Review — two registry articles state that no recurring delivery canary runs

**Version / slug:** `runtime-proof-no-live-canary`
**Date:** `2026-11-28`
**Author:** `echo (Telegram Parity, asked by the Chief of Staff on 2026-11-28 because Design Standards, which owns the registry, is paused)`
**Second-pass reviewer:** `independent read-only reviewer subagent (see the Second-pass review section)`

## Summary of the change

Two articles of `docs/STANDARDS-REGISTRY.md` said the delivery canary was live. The main one, *Runtime End-to-End Proof — the canary standard*, said the G4 delivery canary was live on the originating fleet. On 2026-11-28 the running job lists of all five machines (`GET /jobs?scope=pool`) held no delivery-canary job. **Correction, 2026-11-29:** that check was wrong for the standbys, whose running job list is empty because only the lead machine runs the scheduler. A recheck of the installed job catalogs (`.instar/jobs.json`, `.instar/jobs/user/`, `.instar/jobs/schedule/` on each machine) found the canary scheduled on one machine, the Mac Mini (`.instar/jobs/schedule/delivery-canary.json`, every 30 minutes), so it runs only while the Mini leads. Its last recorded state there (2026-11-28 05:04 UTC): 35 failures, last error "DELIVERY DRIFT: 1 finding(s)", 0 alert delivery attempts. Whether that was real drift or a broken script is a separate finding, assigned to Telegram Parity by the Chief of Staff on 2026-11-29 (CMT-129). The article text now says exactly this; the countdown is unchanged. The only shipped recurring prober, `src/core/RopeRecoveryProber.ts`, dials links already marked dead, is off on the fleet and runs dry on a development agent.

The article's Rule, Merged-into, In-practice and Applied-through fields now say so, keep the countdown `STD-SUBCOUNTDOWN-runtime-probe-generalization` (2026-12-21) unchanged, and name the app send round-trip probe (Telegram Parity) as the tracked remedy. The sibling article *A Refusal Stays a Refusal* made the same claim in its Merged-into and Applied-through fields; both now say it is scheduled only on the Mac Mini and runs only while that machine leads; its Applied-through field names the same countdown and its Merged-into field points to *Runtime End-to-End Proof*. Both articles are in the Building family, so its area audit is re-recorded in the same commit (`docs/audits/runtime-proof-no-live-canary-building-2026-11-28.json`).

**The 2.0 books (One Constitution, Two Books Aligned).** No matching change is needed there. The 2.0 rule book's Rule 43, Runtime End-to-End Proof (instar-2 `docs/01-the-rules.md`), states the rule only: "Every critical outcome has a live probe that regularly proves it still works in production." It makes no claim that a canary is live, and the 2.0 purpose (`docs/00-the-purpose.md`) does not mention one. This change corrects only the 1.x articles' description of what runs today; the rule and its 2026-12-21 countdown are unchanged in both books.

## Decision-point inventory

None. Documentation and audit data only; no code path, gate or lint changes.

## 1. Over-block

Nothing new is refused. The countdown lint reads the same countdown and date.

## 2. Under-block

Not applicable: no check is added or removed. The article now admits a gap that already existed.

## 3. Level-of-abstraction fit

The correction lives in the two articles that made the claim, at the same altitude. The real fix, a recurring probe, is separate work tracked under the existing countdown.

## 4. Signal vs authority compliance

- [x] No authority changes. The edit is text an owner approves on GitHub.

## 4b. Judgment-point check

There are no competing signals.

## 5. Interactions

- **`lint-documented-only-countdown.mjs`:** exit 0; the countdown is unchanged.
- **`lint-standard-code-backreference.mjs`:** exit 0; the cited files are unchanged (`RopeRecoveryProber.ts` and `ropeProbeContract.ts` were already cited).
- **`generate-standards-hierarchy.mjs --check`:** exit 0.
- **`standards-coverage-ratchet`:** the Building area hash changes, so the family audit is re-recorded in the same commit.

## 6. External surfaces

People and agents reading the registry see the corrected article. No runtime behaviour, owner screen or message changes.

## 6b. Operator-surface quality

Not applicable: there is no operator UI.

## 7. Multi-machine posture

Repository text only, so it is machine-independent.

## 8. Rollback cost

Revert the commit; the article and the audit record return to their prior state.

## Evidence pointers

- `GET /jobs?scope=pool` from the M5, 2026-11-28 about 18:08Z: `peersQueried 4, peersOk 4`, zero mentions of `delivery-canary`. The Studio's own `GET /jobs`: 108 jobs, none a delivery canary.
- The Studio files API shows `.instar/scripts/delivery-canary.mjs` (modified 2026-11-26) and `delivery-canary.sh`; the script only prints its summary, and no run record for it exists in the Studio's `.instar/logs`, `logs` or `.instar/state`.
- `src/core/RopeRecoveryProber.ts:209` opens a check only on a dead link; `src/commands/server.ts` (U4.3 block) gates it with `resolveDevAgentGate` and defaults `recoveryProbeDryRun` to true.
- `upgrades/side-effects/instrument-semantic-liveness.md:31-33` (2026-08-01) is the last in-repo reference to the agent-home canary (it shows the script existed, not that it ran).

## Second-pass review

**Reviewer:** independent-verifier (claude-code subagent), read-only, launched by the Telegram Parity session with no part in writing the change. It worked from the diff in the worktree only.
**Verdict:** CONCUR, after four rounds.
- Round 1, NOT CONCUR: four wording findings (the canary existed as an agent-home script; "only shipped prober" overstated, the lease hand-back check is one-shot, `src/commands/server.ts:31740-31758`; the Merged-into sentence contradicted the Rule; unverifiable spec dates). All fixed.
- Round 2, CONCUR on the article, plus the sibling article *A Refusal Stays a Refusal* (lines 653 and 658) making the same claim. Fixed.
- Round 3, NOT CONCUR on these notes only (they still said one article; the audit was not yet written; one pointer overstated). Fixed.
- Round 4, CONCUR: `auditSha256`, `convergenceSha256` and `areaSha256` match the files and `standards-coverage.mjs --json`; the floor stays 34/40; `standards-coverage.mjs --check` fails only on the direction guard for the two edited articles, which needs the operator's approving review on the commit. Prober facts confirmed at `src/core/RopeRecoveryProber.ts:209`, `src/core/devAgentGate.ts:44`, `src/commands/server.ts:7718,7731`.

### Second revision: the registry owner's wording (2026-11-28 15:00 PT)

Design Standards asked for three wording changes (fleet scope; the app probe as the first covered outcome, mesh refusal and others separate; "existed as an agent-home script", not "ran"). Applied to both articles and reviewed by an independent reader from a different model family.
**Reviewer:** Codex CLI (`codex exec --sandbox read-only`), no author context. Rounds 1 to 3 NOT CONCUR on wording (missing scope, implied activity, an overstated prober description); all fixed. Round 4 CONCUR. Details in `docs/specs/reports/runtime-proof-no-live-canary-building-review-2026-11-28.md`.

## Re-audit (2026-11-30)

The 2026-11-29 canary corrections left the Building family audit stale (Standards Enforcement Coverage red). An independent reviewer found four wording problems: a weakened alert-once duty, an unconditional lead-role claim, the canary listed inside the protecting structure, and undated "today" wording. All four are fixed, and the same reviewer accepted on round 2. Report: docs/specs/reports/runtime-proof-no-live-canary-building-review-2026-11-30.md. The family audit and ledger are re-recorded with the floor unchanged. Coverage and registry tests pass (38 + 41). The direction guard still needs the operator's approving review on the exact head.
