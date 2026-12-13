---
title: Squash landing verification credit
parent-principle: "Structure beats Willpower"
eli16-overview: docs/specs/local-verify-squash-main-credit.eli16.md
review-convergence: "2026-12-07T22:56:56.970Z"
review-iterations: 10
review-completed-at: "2026-12-07T22:56:56.970Z"
review-report: "docs/specs/reports/local-verify-squash-main-credit-convergence.md"
related-work-review-sha256: 6269c0411ef816814de573784da552fc7bf5c97cfc2b83f78aad34b53439fc77
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 3
cheap-to-change-tags: 0
contested-then-cleared: 0
approved: true
approved-by: "Echo, design approval after Chief handoffs 91984d82 and a1dcc381 and Identity design review f94c74ca"
approved-date: 2026-12-07
---

# Squash landing verification credit

After GitHub lands a verified change on main, the Studio normally runs the suite again. On December 7, the Studio spent about 51 minutes per repeat after landings that preserved the exact tree the verifier had already tested. Squash merges produce a commit with one parent, which the existing two-parent shortcut does not recognize.

This extends the existing Local Verify authority under the Constitution's Structure beats Willpower standard. The coordinator checks exact recorded evidence and falls back to a real check when proof is unavailable. The bounded independent baseline preserves main's separate evidence source.

Extend the protected main equal-tree check in the approved Local Verify Merge Authority specification to squash landings. Verify the GitHub association for the exact landed commit, the PR's merge SHA, repository, base branch and source head. Match the sole parent to both the last green main head and the base in the same retained qualifying signed import. Compare the landed commit tree with the signed full record’s tested synthetic merge tree (`mergeTree`). Require matching current policy, runtime, verifier, successful complete gating lanes, and no borrowed coverage. A successful run may include an already-approved retry that passed alone by name; credit applies only to that exact equal-tree landing and records the retried files and test names. A PR credit does not refresh the local main baseline or turn the retry into clean evidence. A local full `main` run establishes the independent baseline when it succeeds with complete gating lanes and none of its retried files repeats within the retry set; `greenMain.notClean` continues to list retried files. Keep the file set from every main retry and every credited changed run for a rolling 24 hours. A repeated retry refuses that credit, clears the baseline and reports the file as a flaky test for Small Failures. Only a fully clean, current local main full that establishes a baseline clears the set; a retrying run adds files without clearing any. The set ages independently of baseline refresh. Store the set and the last clean-main marker in the existing local flaky-history record, bound to the exact full-evidence head, completion time, machine, verifier, policy, Node version and continuous lease holding. Before a local attempt can change retry history, write a durable pending marker with that attempt's token; clear only that token after the combined history write succeeds. This prevents an older asynchronous completion from clearing a newer attempt's marker. At boot, restore the set only when the state, matching full-evidence receipt, and lease continuity all validate and no pending marker exists. If history is missing, malformed, stale, from another machine or lease, or has an outstanding marker, retry history stays unknown. While unknown, a changed-run record with any retry earns no equal-tree credit, and a retried main run cannot establish or refresh the baseline; both decisions use reason `retry-history-unknown`. A clean, complete, current local main full clears the set and marks it known. A retry-bearing main may establish the baseline only when history is known and none of its retried files repeats. Lease loss clears both the receipt and retry history. Red or incomplete main runs establish no baseline. A missing or ambiguous association earns no credit.

Require an independent current-head local full after boot or lease acquisition unless the startup observation can reuse the exact retained local receipt described below. Allow no more than five equal-tree credits between local fulls, and require a local full before another credit at 24 hours. Five credits may be consumed. The sixth otherwise eligible landing requires a full immediately when its normal debounce permits. If main is idle after five credits, the next full is due at the 24-hour time threshold, not immediately after credit five. At 24 hours a current-head local baseline is due, even on idle main. The observer explicitly queues the already-handled head. The local scheduler gives a ready overdue baseline the same fair-share priority as aged unverified main, even without an unverified merge, leaving resumption and capacity gates intact. The same priority applies after boot or lease change when a fresh baseline is required, so PR traffic cannot starve it. The extra priority is spent on the first local baseline launch attempt, even if spawning fails or main moves before it finishes. Further starts use normal fair share until a qualifying full completes or a new boot or lease acquisition resets the budget. Age-only suspect main preserves this priority; an actual failure keeps the existing red-main and suspect alternation rules. Record a cadence request only after successful queue insertion while the baseline is required. An optional request during a fresh budget does not move this timer. If a queued required run exhausts its bounded retries, credit stays blocked and the health readback stays due. Idle polling retries cadence no sooner than 24 hours after that request, avoiding a fresh retry loop on every poll. A due baseline takes priority over release collapsing into completed or peer evidence. A synthetic release-only child can still share its parent’s already scheduled local full. When a squash child lands while its parent's local full is running, that parent's green may establish the baseline through the proven child only under the retry rule that lets the parent establish it directly: no retry, or a first retry while retry history is known. A repeat retry or a retry with unknown history refuses the child, and the child still passes every proof check above. Credit stays unavailable until a successful local full starts and finishes within the same active lease generation or a compatible startup receipt establishes that baseline. If asynchronous evidence arrives after a lease or head change, the new observation owns fallback scheduling. None of the shortcuts advance the local trust anchor or the per-file baseline. Recheck lease epoch, main health, current head and budget after asynchronous reads. Preserve ordinary dispatch on missing proof and the existing red-main behavior. Perform one bounded GitHub association read per eligible observed head. A full response page is incomplete evidence and falls back to a real main run at the next slot. No data truncation or inferred uniqueness can grant credit. Existing queue coalescing handles superseding heads. The earlier derived-at-start PR lookup also reuses exact verification inputs; it cannot identify a protected landing. The squash path reuses the retained signed-import proof validator for post-merge evidence and independently checks GitHub lineage. Change the healthy unchanged-head wait from ten minutes (the `MAIN_VERIFY_LIMITS.debounceMs` value on base `d68d1ae1`) to two minutes in the candidate while retaining the thirty-minute cap and the existing unhealthy cap. This is a stable-head threshold at the existing polling cadence. For example, a head first observed at 12:00 becomes eligible when it is still observed at 12:02, then waits for the ordinary test slot. If observed heads keep changing, the healthy cap is 30 minutes after the first unverified head was observed. A release-only alias that leaves the last green head at its covered parent can conservatively trigger a full at the next squash.

A local proof, if added independently, will need review of its provenance and binding. This change relies on the existing qualifying signed import path.

## Authority and evidence

The live GitHub commit and repository-scoped association establish the landing; an absent, ambiguous or off-pin association falls back to an ordinary full. The retained signed-import lookup supplies verifier evidence, not landing authority. The holder re-reads main and checks its own lease generation and health before granting credit. A credit updates main health and consumes one lease-local slot synchronously after the final checks. The healthy path of MainHealth.onVerify updates lastGreenHead and attempts the watermark synchronously before the returned promise settles. Retry-history persistence is a separate, fail-closed receipt: a durable attempt marker remains if writing the combined retry state or removing that exact marker fails, so boot cannot reuse an older state. A failed write disables retry-bearing credit and baseline refresh until a clean current local main durably records the state. A repeat cannot consume another slot because the first grant advances the previous green head. A superseded head cannot earn credit from a later stale read. If the same active holder encounters a successor in its final protected main read while the credit budget still qualifies, it passes that SHA to the ordinary observer. If the budget expires during that read, equal-tree credit is refused. A healthy fallback launch independently rereads protected main in the scheduler and retargets or waits. The existing deliberate suspect-main second-strike rule may still rerun the pinned failing head in order to confirm it. A failed or malformed final ref read clears the observation and gives no credit or immediate stale launch. The next successful authoritative poll re-observes main and queues it if due. To refresh the cadence baseline, a local full must cover the then-current head when accepted. This check does not change ordinary recording of failures or main-suspect; a running check is never canceled because main advances. When a due run cannot refresh the baseline, the current head stays due and the normal observed-head scheduling handles its pending check. A successful baseline completion anchors the local cadence across later landings in the same lease, and grants no basis for a subsequent holder to skip its own baseline. Main health displays the last completed baseline and whether it is due, even after retry exhaustion.

## Multi-machine posture

The scheduling budget belongs to the serving coordinator's current lease generation, not to the repository or a peer. No counter is transferred at handoff; a new holder starts with a real full. Retry history is machine-local, and the boot restore checks both the saved identity and the uninterrupted lease. Existing durable signed-import proofs and main-health records retain their existing storage and authority. The added retry-history field is optional and older records remain fail-closed until a clean current local main writes it. Roll back by reverting this change; older retry-history fields are ignored by prior versions.


## Coverage boundary and related work

The proof covers the configured gating file inventory on the same tested tree under the same verifier, policy and Node runtime. The existing package lint list runs in both contexts. The required-audits lint uses a merge-base read of the same audit subtree covered by the scoped object proof. The lint that checks tracking markers for postponed work is called with `--staged` in both clean synthetic worktrees, so it does not compare different parent histories on this path. PR and main checks both use synthetic commits; the PR synthetic commit has two parents and the main synthetic commit has one. Exact file coverage does not imply that time-sensitive or Git-history-sensitive observations are identical. For example, the unit audit convergence ratchet can inspect the PR-specific audit change context. A squash can earn credit only when the audit subtree, canonical standards registry, audit validator and its direct non-built-in helpers, and the context-sensitive unit test are unchanged from the signed base to the landed commit. Compare their object IDs and modes using complete, exact GitHub Git-tree reads, not a capped pull-request or commit file list. A changed, missing, truncated, malformed or unreadable scoped read dispatches a real main full. Unchanged scoped objects preserve already covered main inputs. They do not assert that a stale PR source head read identical audit history. When a protected verifier change adds another gating check that observes PR-only context, review and enroll its exact dependencies in the squash proof or require a real main run for that context. Beyond the named audit check, the guarded shortcut deliberately accepts the limited possibility that an ordinary new test or external runtime condition behaves differently in landed-main context. Such behavior is observed in the next independent real main run if it remains present. Credit is never a claim that those time- or history-dependent outcomes were observed. Real main runs remain the independent observation of landed-ref behavior. Credits never stand in for that baseline.

The merge-authority spec and the existing guarded two-parent implementation shipped in #4386 are the closest matches. Searches of local design documents for equal-tree credit and signed-result reuse, and GitHub PR titles for equal-tree and main verification, found no literal competing squash-credit match in the searched results. The signed-import path is reused. Signed distributed shards are separate work and are outside this change.


## Decision points touched

A boot or same-holder lease acquisition may reuse a retained independent local full only while main is healthy and its observed head is the persisted last-green head. The receipt must name that exact head, local machine, verifier fingerprint, policy, and Node version. It comes from an unborrowed local success with executed passing tests in all three gating lanes and must be younger than the existing 2.5-hour receipt bound. A future timestamp, foreign holder, unusable fleet lease epoch, broken continuity, or changed installed verifier requires a fresh run. Lease acquisition still resets the squash-credit budget. Receipt reuse restores the baseline at its original finish time, so the 24-hour due point does not move. Observation without scheduling cannot consume the startup decision. A queued main run that owns the protected target completes that startup decision before dispatch.

When the persisted last-green head was credited rather than run, the same startup observation may keep that credit instead of running the head again (Chief GO 843e0dbb, December 12; observed on #4585, credited at 11:06 PT on December 11 and then refused after each of four restarts). The credit leaves a receipt in the peer-trust state that names the head, the landed tree, the PR, its tested head and base, the evidence kind, the signed attempt id, the credit count, and the machine, verifier fingerprint, policy and Node version. Only a credit with no retried file, written under a recorded lease holding, leaves a receipt. After a restart every part is checked against live evidence: the active head and its tree as GitHub reports them, a protected read of main, the retained evidence record with all three gating lanes green and no retry, the installed verifier, and an unbroken holding. The receipt stores no baseline time. For a signed import the baseline is the finish time of the full-evidence local main the credit rested on, which must still be the saved anchor, clean, and inside the 2.5-hour receipt bound. For a local run of the exact tree it is that run's own finish time, inside the 24-hour bound. The credit count is restored as recorded, so a restart neither returns spent credits nor counts the head a second time, and the 24-hour due point does not move. A malformed, mismatched, incomplete, expired or tampered receipt, a changed fingerprint, policy, Node version or machine, a lease gap, an unreadable protected main, or missing evidence queues the full local check exactly as before. A repeated-retry refusal, a failed retry-history write and a broken holding delete the receipt. This shortcut does not advance the local trust anchor or the second clock, so a local corroboration run that is already due still runs. A deliberate full check of the credited head (a rerun, a shared-failure check, a local corroboration) outranks the receipt, because a queued local main check is not saved across a restart: no receipt is written while such a check of that head is queued or running, and one asked for later deletes the receipt, also while a restart proof is in flight. Until that check has run, a restart runs the head in full. If the deletion cannot be written, the existing retry-history persistence failure path clears the baseline and the receipt authority for the running process.


| Decision | Classification and evidence |
| --- | --- |
| Whether a squash can reuse a signed test result | invariant; basis: enumerable-domain; evidence: the protected GitHub landing, sole parent, exact tested tree, current signed full, scoped unchanged audit inputs and live lease must all agree. Any mismatch uses the original verify path. |
| When to schedule a new independent main full | invariant; basis: external-constraint; evidence: Chief handoff a1dcc381-2256-45d7-b739-80c2f3f4dab5 on December 7 at 14:16 PT adopts “at most five consecutive credited landings and a real main run at least every 24 hours and at any boot or lease change.” Identity review f94c74ca-ab3f-47f3-857d-a1226db6454a confirmed the staged audit and cadence design. Boot and lease rollover require a fresh local full unless the exact compatible retained local full qualifies under the startup receipt exception approved in Chief handoff 11c6afbc and Identity handoff a3d65af9. Five consecutive credits and the 24-hour due point are the explicit cadence approved by the Chief and Identity. Five credits bound how many landings can pass without an independent observation even during a burst. The time limit also covers idle main. |
| Whether a stable healthy head qualifies to enqueue | invariant; basis: external-constraint; evidence: Chief handoff 91984d82-516c-4fbe-b3cd-dce3eb7fcf69 explicitly changes the healthy wait to two minutes; the existing thirty-minute healthy churn cap stays unchanged. Protected main is polled and a transient stale read must not authorize a verify of the wrong head. Main is polled at the existing cadence. Keep two elapsed minutes of stable identity and the final fresh protected read, including the same stale-read resistance as the existing unhealthy threshold. |

## Maturation plan

- **test-agent-live:** Run the focused Mini service, HTTP route and server lifecycle fixtures with real Git tree provenance readbacks and a typecheck on the composed candidate. Exercise credit and fallbacks using an isolated state directory, a retained signed-import fixture and a controlled clock. The Mini receipt is required before the dev coordinator uses the change.
- **dev-agent-live:** Read the first post-install green local baseline, qualifying squash credit, and ordinary fallback on the Studio coordinator. Track credit and fallback counts from verifier records.
- **fleet:** Extends an existing installed verifier behavior. Adopt through the ordinary signed build update once the deployment review clears.
- **graduation criterion:** Verify a real current-head local full when no boot receipt qualifies, reuse of an exact compatible receipt without advancing its age, one exact eligible squash credit, one refusal for missing or scoped audit evidence, and a local full in place of a sixth otherwise eligible credit. Verify that the local baseline timestamp stays unchanged during credit.
- **dark-window:** None for the existing path being extended. The new behavior refuses without its evidence. Rollback is the package/code revert.
- **ladder:** localVerify.mainAgeDurable

## Related work

```related-work-json
{
  "observedAt": "2026-12-07T22:27:45Z",
  "paths": [
    "src/localVerify",
    "docs/specs",
    "project-registry"
  ],
  "keywords": [
    "equal-tree",
    "post-merge verification",
    "result reuse",
    "main health"
  ],
  "semanticScope": "Post-merge reuse of an independently verified tree and cadence of independent main checks.",
  "mergedLookbackHours": 720,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "locator": "evidence:studio-projects-read-20261207",
      "evidence": "Queried live Studio /projects (32 items) and filtered titles and IDs for test-line, throughput, pipeline, verification or merge.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "pipeline-strategy",
          "decision": "set-aside",
          "reason": "Owns the broader pipeline scoreboard and batching, not the current credit predicate."
        }
      ],
      "limit": "Project titles/IDs were searched, not every private project artifact."
    },
    "open-specs": {
      "coverage": "checked",
      "locator": "repo:docs/specs",
      "evidence": "Local design search for equal-tree credit and signed-result reuse, then read known merge authority parent.",
      "matchCount": 2,
      "matches": [
        {
          "ref": "docs/specs/local-verify-merge-authority.md",
          "decision": "extend",
          "reason": "Keep the dispatch, fallback, red-main and release policies; extend landing evidence to squashes."
        },
        {
          "ref": "ACT-145 (merge-authority section on future batching)",
          "decision": "set-aside",
          "reason": "Bors-style batching and strict base pinning change how candidates land; this change verifies eligibility after an ordinary squash."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "evidence": "Queried GitHub open titles for equal-tree and main verification and open bodies for post-merge verification; no squash-credit PR matched.",
      "matchCount": 0,
      "matches": [],
      "limit": "Search used exact phrases and GitHub indexing, not every open body."
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "locator": "https://github.com/JKHeadley/instar/pull/4386",
      "evidence": "Queried monthly merged PR bodies for main health and inspected the introducing commit via Git history.",
      "matchCount": 3,
      "matches": [
        {
          "ref": "#4386",
          "decision": "extend",
          "reason": "Adds protected two-parent equal-tree lookup and fresh main dispatch."
        },
        {
          "ref": "#3321",
          "decision": "reuse",
          "reason": "Keep existing peer-versus-local eligibility checks when the baseline is fresh."
        },
        {
          "ref": "#3112",
          "decision": "reuse",
          "reason": "Retain main retry and re-arm policy."
        }
      ],
      "limit": "Phrase filter with 25-result cap; introduction separately verified by Git source history."
    },
    "project-registry": {
      "coverage": "checked",
      "locator": "evidence:studio-project-registry-20261207",
      "evidence": "Read the local project registry with one echo row; the live project inventory is covered separately.",
      "matchCount": 0,
      "matches": []
    }
  }
}
```

## Cold-start fallback after two independent full greens

The lease holder may establish an in-memory credit baseline when a clean baseline is missing and retry history is unknown. Two distinct, consecutive full local main runs must pass on the exact current head and tree under the same verifier, policy, Node, lease and credit generation, with identical complete lane inventories. Each first-pass failed file must pass in isolation. Their file sets must be disjoint from each other and from retained unexpired retry observations. One qualifying run queues one confirmation on that head. A new head, changed authority or coverage, a failed or incomplete run, an overlap, or a restart discards the pair. The union keeps its observation times and the baseline has the existing budget and age limit. A fallback creates no full-evidence anchor or startup receipt and cannot renew its budget from one retried run. An ordinary qualifying clean local run returns to the normal baseline path.
