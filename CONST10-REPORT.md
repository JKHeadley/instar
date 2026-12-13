# CONST10 report: round 10, the last spec round

Nothing in this round was compiled, tested or run (no tsc, vitest, npm, pnpm or node). All changes below are read-and-edit only and need the gate run before review.

Scope rule for this round: fix real defects only, add no mechanism beyond what each fix needs, and record the rest.

## Fixes

| # | Finding | Change |
|---|---|---|
| 1 | The approved-body endpoint released a stored description on an approval id plus the shared bearer. | Removed `GET /github/pr-description/approved/:approvalId` and `approvedBody()`. `reinvokeText` now carries the approved body between two marker lines, inside the server's own message to the asking session. An `unreached` item carries the same text and is delivered privately to the Chief's session (`deliverToChief`); the topic raise only says where it went. |
| 2 | Re-invocation checked only the machine lease. | Lease re-checked right before each delivery, and the server's `reinvoke` delivery (and the new result push) sends only to a session running on this machine at that moment (`_ownsSessionNow` in `server.ts`); otherwise `not-delivered`, retried, then the Chief. |
| 3 | Dispatch was not conditional on the live baseline. | GitHub's pull request update has no conditional form, so the spec states the bracket: the admission live read immediately before the write, and the readback after it. A readback showing neither text is `mismatch`, now worded as a conflict in the Chief's line and in the result message, never a match. |
| 4 | The baseline claim was effectively per machine at a handover. | The claim is the replicated record (agent-wide). New `baselineHandoverMs` (2 minutes): after first holding a new lease epoch, a holder admits no description dispatch (`holder-unreachable`, approval kept), so the predecessor's write is on GitHub (seen by the live read) or its records have replicated. Uses the lease layer's held-since time when wired (`leaseHeldSinceMs`), else this process's first sight. Single-machine (epoch 0) unaffected. |
| 5 | A paused kept request kept retrying. | Paused requests make no reads until a reset (`trustJourney.prDescription.resumeWaitingAt` after the pause), a GitHub credential change after the pause (in-memory fingerprint, never written), a newer readback on the same pull request, or, for a full queue, room. Chief wording updated. |
| 6 | The split endpoint parsed unbounded bodies. | `boundedBody(PR_DESCRIPTION_SPLIT_MAX_BODY_BYTES, …)` mounted in `AgentServer` before the global parser (journal entry limit plus 4 KB; 413 before parsing). Parts count capped by `splitMaxParts` (default 100, `413 too-many-parts`) right after the bounded parse. Round 7 removed a judgment ceiling of 20; this is a blast-radius bound set well above it. |
| 7 | `canary-refused` left no trace. | `PrDescriptionCanary.refuse()` writes a local trace line (`traceRefusal`, `state/pr-description-canary-refusals.jsonl`, bounded at 1 MB) before every refusal, including the preflight route; a failing trace never changes the answer. |
| 8 | An install observing for a failed connector fell to refusal when the server went offline. | Readiness persists observe reasons in the agent config (`trustJourney.prDescription.observeReasons`, written atomically and only on change, cleared when none). `configObserveReason(config, repo)` reads it; the guard CLI passes the repository. |
| 9 | The caller had to poll for its result. | Every recorded result (match included) is pushed to the calling session through the same ownership-gated delivery (`deliverToCaller`); no capability in the text. The capability still pulls. |

## Recorded, not changed

The spec gains "Constitution check residuals": one line each for the 51-request and 4 MiB caps, the split total, the 7-day readback bound, the canary quotas, the write-breaker latch, the graduation explanations and the re-invocation count: why each bound exists and how an operator overrides it. The two ruled divergences (the offline veto, the quotes) are restated there.

## Files

- Code: `src/core/trustJourney/{TrustJourneyRuntime,TrustJourneyStore,prDescriptionDiff,prDescriptionReadback,prDescriptionCanary,prDescriptionReadiness,prDescriptionGuardMode,prDescriptionTuning}.ts`, `src/core/prDescriptionGuardCli.ts`, `src/server/{routes,AgentServer}.ts`, `src/commands/server.ts`.
- Tests (unrun): `tests/unit/{pr-description-readback,pr-description-dispatch-fence,pr-description-canary,pr-description-readiness,pr-description-tuning,dangerous-command-guard-pr-description}.test.ts`, `tests/integration/pr-description-diff-card-routes.test.ts` (round 9 re-invoke test now reads the body from the message and asserts the old route is 404; new paused-resume and too-many-parts tests).
- Docs: the spec (drain, §3 J, §4, §5, §7 round 10 rows, tunables, constants, residuals), the ELI16, `upgrades/next` (CONST10 section), `upgrades/side-effects`, the awareness note.

## Known limits

- An `unreached` item whose private delivery to the Chief also fails is not retried; the topic raise says the approval stays unused.
- The handover wait without a lease held-since source restarts on a process restart (conservative).
