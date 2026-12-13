# CONST9 report: pr-description-route, round 9

Inputs: conf-17 (11 findings) and conf-18 (12 findings).

Nothing was compiled, tested or run. Every change was made by reading and editing files only, and every new or changed test is unrun. The two ruled divergences (offline veto and quotes) stand as recorded.

## Items

1. **Section 7 contradiction.** The section 7 readiness matrix now states sections 5 and 6 exactly, in three lists:
   - **observe:** missing credential, no access, no approval path, card off, a connector that cannot write, write breaker open or latched, no canary source, after-readiness without a match, no full-diff surface;
   - **refuse with the lapse named:** transient lapses only;
   - **refuse with the outage message:** an outage, unless the config states observe.

   I swept the rest of section 7 against sections 5 and 6 and found no other conflict.

2. **Drain through dispatch.** The write belongs to the connector, so the server cannot make it itself. Instead the server re-invokes the asking session:
   - `reinvokeApproved` runs on every readback pass. For each approved, unused kept or split edit, it sends the asking session (`raisedBy`) one message through the message router. The message carries no capability.
   - The new route `GET /github/pr-description/approved/:approvalId` serves the stored body, so the session needs nothing from memory.
   - Attempts are bounded by `reinvokeAfterMs`, `reinvokeBackoffMs` and `reinvokeMaxAttempts`, each recorded as a durable `pr-description-reinvoke` record. After that the edit is `unreached` and raised to the Chief once.
   - Split records now store `raisedBy`.
   - Every "nothing to call again" answer now says "kept; the server will re-invoke you".
3. **Canary settle.** Settling a run that has already dispatched skips `runGate` entirely (no admission check, no budgets). A run that has not dispatched is still gated.
4. **Convergence.** New tunable `canaryWriteTrialMax` (2). After that many failed trials the breaker latches (`write-breaker-latched`):
   - A probe returns 409 and no longer admits a trial.
   - Only a reset (`writeBreakerResetAt`, set by the operator or the Chief) or a readback match of a non-canary write re-admits.
   - Failed writes therefore stop at `canaryWriteBreakerFailures + canaryWriteTrialMax`.
5. **Capability reissue.** The store now records when a reissued capability was delivered. During a rebuild:
   - nothing is re-minted while a delivered capability is younger than `chiefReissueValidMs` (7 days);
   - nothing is re-minted within `chiefReissueBackoffMs` (1 hour) of the last attempt;
   - at most `chiefReissueMaxPerPass` (10) are delivered per pass.
6. **Claims.** With proof, a claim is released at once with no quiet period, and fenced. With no proof source wired, the fallback releases after `baselineClaimTimeoutMs` as `claim-timeout`, also fenced.
7. **Canary pull cutoff.** It is now derived: `JOURNAL_ENTRY_BYTES` + 4 KB, because the status answer is one canary journal record plus a wrapper of under 1 KB.
8. **Readback past the 24-hour budget.** A Retry-After pointing past the budget gets one durable read at GitHub's stated time, within `READBACK_OUTER_BOUND_MS`, a fixed 7 days. The reason for that bound is stated: an unsettled readback holds the baseline, and 7 days equals the lifetime of a queued card. A read that itself runs past the budget gets no further deferral.
9. **Graduation.** A `no-baseline` result is judged by both reviewers, each with a reason, and is never an automatic veto.
10. **Intake caps.** Both are now derived from the measured trust journal:
    - `waitingMaxBytes` is half of the 8 MiB `trust-grant-record` file (4 MiB);
    - `waitingMaxCount` is that budget divided by the 80 KB entry limit, which is 51 (it was 50).

    A test pins both to their sources in CoherenceJournal.
11. **Readiness is per agent.** When a connector-side check is wired, a serving agent is ready only after its own account passes that check. Without one, a fixture match proves only the fixture route, and failures of the serving agent's own account surface in its own dispatch readbacks. This is stated in section 6 and in the readiness comment.

## Files

**Code:**
- TrustJourneyStore (`pr-description-reinvoke`, split `raisedBy`, reissue history, `splitRecords`)
- TrustJourneyRuntime (`reinvokeApproved`, `approvedBody`, `reinvoke` dependency)
- prDescriptionDiff (`reinvokeText`, kept answers)
- prDescriptionReadback (unreached raise, reissue bounds, immediate claim release, outer bound)
- prDescriptionCanary (settle, latch, non-canary re-admission)
- prDescriptionTuning (derived budgets, new tunables)
- prDescriptionReadiness (comment)
- routes (approved-body route)
- server.ts (`reinvoke` and `reinvokeApproved` wiring)

**Tests:**
- readback (claims, reissue, outer bound)
- canary (settle, latch)
- tuning (derived pins)
- integration (re-invoke happy path, then unreached)

**Docs:** spec, side-effects, upgrades/next (CONST9), eli16, awareness.

## Risks to check when tests run

- `waitingMaxCount` is now 51, so any row that assumed 50 needs updating.
- Readback tests with orphan claims and no proof source now release them after 10 minutes as `claim-timeout`; before, nothing was released.
- In server.ts, `reinvoke` uses `messageRouter` and `_meshSelfId` in the runtime's dependency block. I checked by reading that both are in scope there, but this is not compiled.
