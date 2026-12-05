# Side-Effects Review — completion-claim check observes a sample while in dry run (CMT-2205)

**Version / slug:** `claim-check-observe-sample`
**Date:** `2026-11-30`
**Author:** `echo`
**Second-pass reviewer:** `independent reviewer (see Second-pass review)`

## Summary of the change

Tier 1 (small, reversible by one setting or a revert). `src/monitoring/CompletionClaimVerifier.ts` gains `generalObservationSampleRate`, `inObserveOnlySample()`, the exported `generalSampleBucket()` and an `unsampledTurns` stat; `enqueue()` returns `{ accepted: false, reason: 'not-sampled' }` for a turn outside the sample. `src/server/AgentServer.ts` passes the configured rate, defaulting to 0.25; `src/core/types.ts` declares the setting; `src/core/devGatedFeatures.ts` updates the feature's justification text. Tests: one new unit file, one new e2e file, and two existing e2e files pinned to rate 1. Effort: no spec rounds (Tier 1).

## Decision-point inventory

- `CompletionClaimVerifier.enqueue` admission — modify — while dryRun and general observation are on, admits only the deterministic sample.

---

## 1. Over-block

No block/allow surface on agent behaviour: the check is observe-only in the mode where sampling applies. "Over-block" here would be an unobserved turn that we wanted measured; at 0.25, three quarters of turns are not measured, by design, and `unsampledTurns` makes the gap visible.

---

## 2. Under-block

No block/allow surface. When dryRun is off the sample does not apply, so the check's future acting mode is unchanged.

---

## 3. Level-of-abstraction fit

At the admission seam that already decides prefilter, size bound and duplicates — the single place every observation enters. No new layer.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change has no block/allow surface.

It reduces how often an observe-only signal is produced. The route's existing rule is untouched: a turn not admitted has no effect in observe-only mode and falls back to the legacy action-claim registration when the check can act (where sampling never applies).

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point: the sample is a cost control on an observation, decided by a hash, not a judgment about content.

---

## 5. Interactions

- **Shadowing / double-fire:** none. `observe()` itself is unchanged; only the HTTP seam's admission changes.
- **Duplicates:** the duplicate check runs after sampling; a repeated message gets the same sample answer, so duplicate accounting for sampled-in messages is unchanged.
- **Replay and grading:** the claim replay harness reads provenance rows; fewer rows will be written. A later replay re-run must use rows written after this ships and grade with an independent judge (the CMT-2538 lesson), since the check's own label is inconsistent.
- **Graduation gate:** the check's failure gate (CompletionClaimFailureLedger) needs at least 20 evaluated turns on each of seven completed UTC days before it can stop being observe-only. Sampling at 0.25 means fewer evaluated turns a day, so on a quiet agent that gate may take longer to fill after a decision to lift dry run. Lifting dry run turns sampling off at once, so the gate then counts every turn; graduation still requires seven consecutive completed UTC days meeting both the volume and failure-rate thresholds, which a quiet agent may not reach either way. This only affects a future promotion, never a decision today.
- **Admission order:** the size bound runs before sampling, so an oversized turn still counts as `coverageIncompleteTurns`. `unsampledTurns` counts enqueue attempts, so a retried excluded attempt counts again.
- **Existing tests:** two e2e files post one message and expect admission; they now pin `generalObservationSampleRate: 1`, so they keep testing the observe path itself.

---

## 6. External surfaces

- `POST /completion-claim/observe` may now answer 200 with `reason: "not-sampled"` for a dev agent in dry run (the Stop hook posts fire-and-forget and ignores the response).
- `GET /completion-claim/stats` gains `unsampledTurns`.
- Fewer model calls and fewer corpus rows (`completion-claim-audit`, benchmark corpus) on agents running the check in dry run. Fleet agents run the feature dark: no change.
- No operator-facing actions.

---

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

---

## 6c. Delight the user (Delight the User standard)

- Screenshots: no visible change — a server-side admission change; nothing a person sees moves.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

**Machine-local BY DESIGN**, as the check already is: each machine observes the turns of the sessions it runs. The sample is a pure function of the message text, so two machines given the same message decide the same way. No notices, no durable state that strands on transfer, no URLs. `/completion-claim/stats` stays local-scope, as before.

---

## 8. Rollback cost

Set `generalObservationSampleRate: 1` and restart the server (the rate is read when the verifier is built at boot), or revert. No persistent state to clean; the extra counter is harmless.

---

## Conclusion

A cost control on an observe-only check, at the existing admission seam, with no change to anything the check could act on. Clear to ship once the independent read concurs.

---

## Second-pass review

**Reviewer:** independent Codex reader (GPT family, codex-cli 0.172.0, read-only sandbox, static read only, no author context beyond the staged tree and this artifact), 2026-11-30 11:23–11:29 PT, three rounds plus a final confirm on the exact staged tree.
**Independent read of the artifact: concur (after fixes)**

Round 1 found that the tests would hit the admission queue's 30-an-hour per-topic cap, an unpinned expected sample, sampling ahead of the size bound, and two undocumented effects (graduation gate, restart for rollback); all fixed. Round 2 asked for independently pinned fixture indices, an honest test title for the dryRun-off case, and qualified replay and graduation wording; all applied. Round 3 found no implementation or test defect and asked for the same wording fix in the plain-English overview; applied.

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. Not a self-triggered controller.
