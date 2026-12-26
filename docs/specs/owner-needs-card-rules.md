---
title: "Needs-you Cards That Can Be Finished in Place"
slug: "owner-needs-card-rules"
tier: 2
approved: true
approved-by: "Echo, after reading the convergence report, for the dark checkpoint. Fleet scope authorized by Justin on 2026-11-25 at 13:08 PST in topic 141385 and confirmed by the Chief of Staff."
parent-principle: "Operator-Surface Quality"
eli16-overview: "docs/specs/owner-needs-card-rules.eli16.md"
review-convergence: "2026-11-25T21:41:40.708Z"
review-iterations: 3
review-completed-at: "2026-11-25T21:41:40.708Z"
review-report: "docs/specs/reports/owner-needs-card-rules-convergence.md"
cross-model-review: "degraded-all-rounds"
cross-model-review-reason: "Codex error, Gemini unauthenticated, independent Claude usage limit"
related-work-review-sha256: ca8f246a02b5ac72abdf6fb603a5cf697eb647724a38aace5b6ac9f9716801db
single-run-completable: true
frontloaded-decisions: 4
cheap-to-change-tags: 0
contested-then-cleared: 0
---

# Needs-you Cards That Can Be Finished in Place

## Problem statement

An owner saw a disk cleanup card with a button to open the dashboard. The agent could handle the cleanup. An audit of the 41 visible Needs-you rows found that all 41 used dashboard links, including approvals and credential requests. The audit recommended one agent route, one navigation summary removal, three vague asks for retirement or clarification, and 36 rows for in-place conversion or exact source authority review. The pooled disk card was additional to the 41 displayed rows.

## Frontloaded Decisions

On November 25, 2026 at 13:08 PST in topic 141385, Justin said, “This needs to be a top level priority for all Instar agents. Until this is working properly Instar is NOT usable.” The Chief of Staff confirmed, “the gate ships ON BY DEFAULT for all agents in the next release, with a migration for existing agents, not only Echo.” The Chief assigned the first slice as “the gate plus the source declarations for these 9, default-on, with migration.” At 15:34 PST the Chief superseded the rollout order: resolve the real-action and enrollment gaps, then open the first PR behind an explicit opt-in. Echo can enable it after merge and acceptance. Fleet default-on and migration follow in a second PR.

The first slice changes what the owner can see. The nine sources retain their existing incident, project or request records. The gate does not resolve, dismiss, approve or close a source record, and the read does not create duplicate work. Source writers must retain agent work in their owning queue or name the authorized project intake when the producer lacks one. A queue count must distinguish work held out of the owner view from confirmed delivery. The first PR keeps admission off when the setting is absent. Fleet activation and migration follow in a second PR. The owner membership contract applies to GET /needs and signed GET /mobile/needs. Dashboard and native clients use that result for Home and each Needs You strip. Direct Health, Attention and Work Board views keep their existing authorization and continue to show operational records to eligible agents. Direct owner-detail parity and verified project-queue delivery are separate source-adapter acceptance work. Source actions and durable queue delivery are verified on their own authority paths, with completion and credential acceptance tracked in this project.

| Source | Agent-owned declaration | Admission evidence |
| --- | --- | --- |
| Attention | Urgency, cleanup and verifier notices do not establish owner action. The producer retains the incident. | Exact active owner action declared by the authoritative source. |
| Health | Recovery issues stay in Health. Missing owner metadata cannot become an ask. | Exact physical or approval prerequisite published by the health rule and its source. |
| Repositories | Missing remote and unpushed refs stay with the responsible backup or repository project. | A separate scoped request for a verified authority gap. |
| Accounts | Automatic and agent-fixable sign-in recovery stays with its account project. | A current protected consent or credential request that only the owner can complete. |
| Plans | Routine readiness, retries and already-authorized rounds stay with the plan. | Current named owner decision with a specific consequence and action. |
| Chief of Staff | Generic waiting and completion verdicts remain signals to the project or blocker ledger. | An independent pending owner decision with a signed request and current evidence. |
| Context | Recovery divergence is a diagnostic. The incident and shortening safeguard remain active. | A separate request for a verified operator-only recovery step. |
| Work Board | Generic approval lanes, agent carriers and internal maintenance do not authorize a tap. Retain existing holds. | A distinct current owner-only permission or sign-off bound to the card record. |
| Trust requests | Exact verified same-agent delivery is internal work. A name or tool label does not prove identity. | An explicitly classified current proposal, exact hash and accepted owner device. Uncertain identity goes to the source for review. |

## Decision points touched

- Admission — invariant. basis: enumerable-domain; evidence: the typed owner action union and source-vetted request identity. Admission requires a matching declared action type, one target, current owner authority and reviewed presentation. These are exact facts from the request service. Only an allowlisted server adapter may declare an action from the authenticated source and audience. A raw writer field, peer display payload, title, source label or urgency is a signal. Include a negative test for a spoofed ownerAction declaration. Unknown authority leaves the source request pending and discloses no details.
- Source ownership — judgment-candidate. When the source cannot establish whether an ask genuinely needs the person, the owning project resolves it under its existing authority. The deterministic floor keeps the item with the source and supplies no owner action. The owning project may route a separate request to Chief of Staff with evidence. A missing arbiter leaves the item held. A source failure on a known approval produces an unavailable status without granting action.
- Execution boundary — invariant. basis: irreversible-consequence; evidence: signed actions can change the bound source decision, so the read cannot execute them. Owner projection does not release holds or execute source work. Signed execution has its existing recheck of current request and caller.
- Migration — invariant. basis: enumerable-domain; evidence: explicit false, explicit true, or absent are the only supported settings. Existing and newly installed agents load the same default-on setting when the release is ready. Migration preserves an explicit rollback value. Validate both startup paths.

## Multi-machine posture

Owner decisions use authoritative source reads on the current serving holder and the existing merged or replicated read for the corresponding source. Account credentials remain on the authorized machine. machine-local-justification: physical-credential-locality. The owner projection is request-scoped and is rebuilt from the current sources. It creates no new replicated database and treats incomplete peer views as unavailable. The project queue owns agent work and the source retains its record across owner-view filtering.

A read has a ten-second end-to-end budget and at most eight concurrent source checks. A bounded scan uses at most 500 authorized candidate checks per response. A timeout or work limit makes coverage incomplete and reports a lower bound with an owner-bound continuation. It cannot certify a final total. Batch repeated exact lookups only within the same request and current authority snapshot.

For retention proof, record the source key and the id of the corresponding agent-visible record or a verified destination receipt. The owner count is not that receipt. Keep an unresolved routing item held at its source when no project intake is yet available.

| Source | Retained record and owner |
| --- | --- |
| Attention | Existing /attention incident and agent access. The producer owns it, or records the destination project receipt. |
| Health | Existing /mobile/health-issues diagnostic and underlying degradation event. The component owner owns recovery. |
| Repositories | Data Safety repository inventory. The repository owner or Stewardship owns backup and publication work. |
| Accounts | /subscription-relogin episode or blocker, retained with the account project and the machine authorized to repair it. |
| Plans | /initiatives initiative and current round or /blockers record. The plan owner owns its next task. |
| Chief of Staff | /chief-of-staff binding and verdict, with an entry in the Chief's blocker ledger when routing is needed. |
| Context | /context-budget/sentinel diagnostic and the underlying recovery incident. Context Budget owns it. |
| Work Board | Existing card in the agent view. Preserve its claim, hold, approval and pickup records. |
| Trust requests | /trust/requests entry under Identity's existing authority. Verified internal delivery uses the existing internal coordination intake. |


## Proposed design

Apply one owner-card admission check before presenting an item from an operational source. The source resolves who can act from its authoritative state and assigns agent-fixable work to its existing owning session or project. Agent-fixable disk cleanup, context repair and sign-in repair use that path. If source authority establishes that only the owner can act, it supplies exactly one typed action. Unknown ownership holds the presentation and remains visible to the source owner.

A source supplies instructions from a reviewed template with typed parameters from that source’s trusted state. Slots accept exact enumerations, display names or numeric values. Reject an inserted command or sentence. The iPhone update procedure uses the reviewed TestFlight template and takes no free-text instruction parameter. The server renders steps from the template and sends those steps to the client. The owner list renders only reviewed copy selected by a template identifier that matches the exact action type. It accepts no free-text presentation object and refuses navigation fields. The signed consent view shows the authorized source disclosure. An instruction card contains all steps needed to perform the owner action. For example, it can describe how to update and reopen the app on the phone. A step that sends the owner to a dashboard page is inadmissible. Retire the card on its exact source success event or a scoped owner acknowledgment when the source explicitly permits acknowledgment. The supported action families are approval, Secret Drop credential collection and ordered instructions. An approval action references either one current approval request or one current batch disclosure that binds several requests. In both cases there is exactly one card action. Approval and decline are choices within that action. If any dashboard or other navigation action remains, hold the card and return it to its owning source for repair. Do not use a dashboard page, work board link or conversation link as an action or fallback. Approval and credential references must resolve to existing current requests for this exact owner. The check cannot create authority or remove an approval hold.

In the owner Needs composer, enforce the check before merging, counting, caching or paginating owner cards. The owner web, app and Mac clients render the typed action in place and retain their existing approval and credential authorization. Team views retain their own authorization and projection. The app and Telegram renderers validate the typed action again immediately before rendering or emitting a card. Telegram only posts to a verified owner audience when that renderer can complete the action in place. Until a signed per-owner approval handler or a protected in-place credential form exists on that surface, keep those card types with the source. Telegram may render text instructions that remain safe and useful if the request is reassigned. Keep ownership-sensitive instructions on a surface that revalidates current ownership before showing them. Revalidate caller, request and ownership at execution for action handlers. An old action message after reassignment returns only a generic unavailable status. A malformed or unresolved action never emits a dashboard fallback.

For a trust approval shown on a paired device, use the existing accepted-device request list and the signed approval challenge. Bind the displayed request to its request ID and proposal hash, and resolve it again under that device's current acceptance when the person acts. Keep the full disclosure in the consent view. The existing device approval route remains the authority and returns the outcome. A console session can read its eligible Needs You list, but the device approval requires the accepted device's presence signature. A disposable browser can exercise the signed flow only when its fixture explicitly supplies a paired test principal and a test signer. A bearer token on its own cannot stand in for either.

The first completion batch is an authoritative manifest of the five exact request episodes identified by the source. Audit positions and titles do not establish identity. Additional batching policy requires its own scope decision. Model it as one stamped approval-batch action referencing the existing completion requests. The disclosure can submit a subset of answered choices and leaves unanswered items pending. An empty submission is refused. After a partial submission, issue a fresh disclosure and signature for only the still-pending requests. Re-read their evidence. The original submission remains available for exact receipt recovery. Test a five-request disclosure with one submitted choice and verify the other four stay pending. Reuse Identity’s paired-device presence challenge, disclosure digests, and signed receipt design. Give project completion a distinct signed action routed to the Chief of Staff completion authority. Bind the exact projects, binding versions, visible evidence and each owner choice to one disclosure. Offer an individual Approve or Decline choice within the single disclosure. The signed bundle records each choice. Recheck each item on execution and return durable per-item outcomes. Key each completion request by project binding and its exact completion episode. Atomically consume the expected request version and verify the signed evidence revision and current eligibility for either choice, regardless of which disclosure or device carried it. The same choice can recover its result, and an opposing choice cannot mutate the consumed request. The completion authority records the result with the project transition, or supports exact recovery by that same key. Test interruption after the first project completes and exact retry of the bundle. Test evidence retraction between signing and execution. Also test two eligible devices submitting opposing choices for the same pending version. A decline consumes that request and leaves the project open without permission to complete it. Repeated evaluation keeps the declined episode quiet. A documented new completion submission with changed verified outcome or binding starts a new episode. A disputed or stale project stays open while other approved projects can finish. The Work Board approval-to-start action keeps its current scope.

For the separate Attention detail and notification acceptance slice, apply the same check to owner entry points for list, pool, detail and the mobile owner detail. The first release claim covers the Needs You list routes and their clients. Existing direct incident access and notification authorization continue under their own policies. Preserve agent lifecycle and incident access through an explicit authenticated agent path. Route agent-fixable observations to the existing owning session or project before they can produce an owner notice. Read-side suppression is a compatibility backstop for older or stale rows. Source rerouting is idempotent by source item and episode and does not close the item. A held row must stay visible to its source. Count undeclared and agent-owned rows diverted from the owner projection. Count known approvals whose verification fails separately and show that they could not be checked without providing an executable action. A confirmed stale approval disappears without an unavailable status. If a current, verified owner ask lacks an in-place action, show only an aggregate unavailable status without the request title, project or action. Revalidate current owner, request and episode immediately before serving or redisplaying cached sensitive instructions. A cache hit never substitutes for that read. If the holder cannot establish current ownership, expose only generic source availability independent of whether a request exists. Do not derive a status from another owner’s history. A recovered holder must resolve the exact current owner and request again before restoring the card.

### Pooled reads and pagination

Apply the owner projection after pooling for the Needs You list. Local and peer detail handlers will use the same projection in the separately tracked Attention detail slice. For bounded peer pages, continue scanning raw pages until enough admitted rows are found or every source is exhausted. Preserve source ID, source-assigned opaque item identity and episode through pooling. Apply source authority classification before cross-source covers or deduplication can remove an eligible action. Owner item counts cover admitted rows only. A bounded incomplete response reports only an explicit lower bound, including zero confirmed so far, and omits an exact total. An opaque, authenticated continuation preserves each source scan position and the owner binding without exposing held rows. Resume at the first unreturned candidate in each source, including a usable candidate already scanned but displaced by the page size. Revalidate before return. Return the continuation even if the bounded scan admits no rows. Expose incomplete coverage if the bound is reached; never turn a page of held rows into a complete empty answer. Resolve action references using the source authority on its current holder. If the holder is unavailable, hold the action. Keep operational records in their existing source stores. Do not replicate credential contents or create a second owner notice.

## First source corrections

Route disk cleanup and context recovery to their owning agents. Route automatic sign-in diagnosis to the account project. Preserve any live operator approval hold for sign-in repair and present it only as an in-place consent action when the source can supply one. Remove the Work Board overflow row from the owner model. Withdraw the exact waiting episodes for Instar App, Remote Access and Feedback Reports using a separate coordinator withdrawal record. The source resolves a live authorized coordinator and current lease. Under its write lock it atomically checks the exact project binding, episode, request version and pending state against owner decision execution. An exact retry returns its recorded withdrawal. A rebound, revised or consumed request cannot be retired by this operation. Publication and action execution both recheck the current exact withdrawal. The record retires only the specific ask. It does not finish, pause, or grant approval for the project. These source corrections do not remove an existing approval hold.

For Chief of Staff waits, derive the episode from the first effective waiting check and the request version from the published decision and the source record that supplied its wording. Carry-forward checks preserve the version when the request is unchanged. A new episode or a changed action or disclosure gets a new identity. Use the complete coordinator journal to resolve past withdrawals, so rotating the journal tail cannot make an old ask reappear. An incomplete read returns unavailable.

The session manager's conversation lock is local to its process and currently protects session launch and audience changes. It does not serialize Chief of Staff decisions across machines. The coordinator writer must own the compare and append under the serving lease, with the lease epoch fenced at the write. For a request-bound completion, gather evidence first, then under that same writer boundary reload the binding and exact request, check withdrawal and pending state, and commit the decision. The shared project finish path currently emits a verified check before its final recheck. Treat that check as a decision side effect and place it behind the withdrawal fence, along with the close. Test both orderings, that a withdrawal during evidence gathering prevents either write, and that a journal rotation preserves the withdrawal.

The journal flush writes queued records one line at a time before syncing them. A two-line flush can therefore persist only the verified check after an interruption. Store a request-bound approval as one journal entry containing the exact request identity and both the verified evidence and close transition. Project and request readers must apply those effects together from that entry. Test restart before append and after append but before acknowledgement. The exact retry must recover the recorded decision.

The existing emitter acknowledges queue admission. The flusher can retry a guard-refused batch later, and its durable sequence watermark covers the stream rather than proving that a specific decision was appended. Before enabling the coordinator adapter, provide a writer that checks the expected lease epoch at the disk append boundary, prevents a refused decision from being retried after a lease change, and acknowledges the exact durable record. Verify lease loss between preparation and append, guard refusal followed by a later flush, and restart recovery of an append whose acknowledgement was lost.


## Verification and rollout

Unit tests exercise the three allowed actions, agent work, unknown custody, zero or multiple actions and dashboard handoffs. Integration tests cover both owner route families, local and pooled attention, mobile and web, direct detail reads, invalid references and no side effects on listing. Provider tests verify disk and automatically repairable sign-in go to the owning project. Production lifecycle tests verify each enabled surface and action combination. App and web in-place actions must complete without navigation. Telegram safe instructions must render directly and stay safe on reassignment. Telegram approval or credential cards stay with their source until the corresponding in-place feature passes its own execution test. The agent path retains held items. Negotiate support for the in-place schema from a tested client capability. The release defaults admission on for every Instar agent. Migrate existing installations using the same feature switch and preserve an explicit rollback setting. Before release, prove startup and migration parity and verify that supported web, phone and Mac clients demonstrate their enabled approval, credential and instruction combinations and meet the first-slice list contract. Telegram delivery and direct detail parity use their separately tracked acceptance. Test a held-only prefix longer than the full scan limit and use its continuation to reach the eligible card. Test sensitive instructions after reassignment following a cache fill. A downgraded client after activation receives a plain update-required status without the pending card details or a dashboard link. The source continues to hold the unresolved decision. Test this downgrade and a reassignment while the holder is unavailable.

## Release activation and migration

Use `needsYou.ownerAdmission.enabled` as the runtime setting. On the first PR, an absent value kept the legacy projection. Now an absent value counts as on for every agent, new or updated. Nothing is written into an agent's settings, so there is no migration. An explicit false remains the way back, with a restart. In a mixed-version fleet, only the node that performs the final owner projection can certify the new contract. Never treat a legacy peer's displayed row as an owner action solely because it was displayed. A holder that cannot provide current authority contributes a generic unavailable source result.

Before the default-on release, run the disabled and enabled paths on disposable agents. Verify all nine sources, the upgraded and downgraded clients and a known pending approval. When a device needs pairing or enrollment, keep the real approval pending under its existing authority. A known owner receives a generic couldn't-check status until the device can act. Pairing or enrollment becomes a separate owner action only when its source supplies a verified, supported in-place step. The rollout proof must include the current Work Board policy decision waiting for a paired device. For an owner who has no accepted device, exercise existing local Mac device pairing and acceptance in Changes to approve, then reopen the exact pending proposal. Prove that the same request becomes actionable without a substitute consent or duplicate ask. If the owner has no usable authorized pairing path, keep activation held for that rollout. Unsupported clients receive the update-required status. Their source requests remain pending. Clients do not append pending approvals or FleetAsk rows to schemaVersion 2. They hydrate only the exact action reference already admitted by the server, and discard stale actionable cache before showing a fresh list. SchemaVersion 1 keeps the legacy behavior. The continuation token is opaque and bound to the caller and current projection. Each client encodes it in the request URL before signing. Keep new execution adapters off until they independently pass their own action tests.

Owner-facing counts are computed only over audience-authorized input. Source results distinguish an authorized current action, known owner verification unavailable, confirmed stale or refused, audience unknown or different, and authorized agent work or undeclared public records. Undeclared audience-authorized records and agent work contribute to the diverted count. Unknown or different audience never contributes to a row, count or request-specific note. An unavailable verification contributes to the approval status only when a separate current audience check has already established the request belongs to that owner. Generic source availability can be reported without reference to any individual request.

The first-release check is an exact owner action that remains reachable on an eligible client, alongside agent work excluded from the owner list and retained in its actual source queue. Check duplicate source keys, cross-source covers, bounded scans with a held prefix, reassignment during a read, a source failure after audience verification, and mixed-version peers. The gate's diverted count measures projection. Source queue acceptance is separate evidence. The first slice does not change trust policy, close any project or choose a new action on behalf of the owner. The Dashboard Home count and strip both use the same authorized projection, including the unavailable approval status. Upgrade the real client request and renderer before activation. The synthetic canary uses an explicitly authorized internal fixture through the same admission path. If that fixture is unavailable, disable its legacy scheduler with an explicit availability state so the rollout does not create false misses.

## Maturation plan

- **test-agent-live:** Run the negotiated owner reads and signed action cases using a disposable agent and fixture owner.
- **dev-agent-live:** Review the immutable dark checkpoint with the Dashboard and Apple clients. Exercise the same pending approval before and after accepted-device enrollment.
- **fleet:** The release defaults the gate on after the supported clients, nine source providers, source retention and migration pass acceptance.
- **graduation criterion:** In-place actions work for eligible callers while all nine agent-work cases stay with their source. Prove startup, migration, downgrade, incomplete reads and rollback.
- **dark-window:** over. The gate is on for every agent. A replay on one agent's real list left no row out without a reason, and a case with a server on which nothing is set keeps every real question in both list formats. Since the first version it hides only what a source itself marks as work of the agent; everything unknown stays an ordinary row with its link, also for an owner without a paired phone.
- **ladder:** needsYou.ownerAdmission

## Related work

```related-work-json
{
  "observedAt": "2026-12-26T20:40:48Z",
  "paths": [
    "dashboard/console/needs-model.js",
    "src/server/needsRoutes.ts",
    "src/server/ownerNeedsSources.ts",
    "src/server/routes.ts",
    "src/core/types.ts",
    "src/data/feature-ladders.json"
  ],
  "keywords": [
    "needs-you",
    "owner-needs",
    "ownerAdmission",
    "needs-model"
  ],
  "mergedLookbackHours": 336,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "The list of projects was searched by its whole text for the terms above. Two rows match.",
      "locator": "evidence:projects-read-20261226",
      "matchCount": 2,
      "matches": [
        {
          "ref": "needs-you-only-real-asks",
          "decision": "extend",
          "reason": "This change is its step: the check that keeps work of the agent out of the list is on for every agent."
        },
        {
          "ref": "dashboard-makeover",
          "decision": "set-aside",
          "reason": "It arranges the pages. What belongs in the list is decided here."
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "The specifications were searched for ownerAdmission and for the name of this document.",
      "locator": "repo:docs/specs/needs-you-owner-source-adapters.md",
      "matchCount": 1,
      "matches": [
        {
          "ref": "needs-you-owner-source-adapters",
          "decision": "extend",
          "reason": "It holds the sources and the row for sign-ins. Both documents say the same about the switch after this change."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "Both open pull requests were read by title and by changed file.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 1,
      "matches": [
        {
          "ref": "#5349",
          "decision": "set-aside",
          "reason": "It changes routes.ts for orders between sessions, not the list."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "evidence": "The commits of the last 14 days that changed the page, the route, the sources or the two documents were read by title.",
      "locator": "https://github.com/JKHeadley/instar/commits/main",
      "limit": "Titles, and not for routes.ts and types.ts, which nearly every change touches.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "#5183",
          "decision": "reuse",
          "reason": "It stopped questions that ask the owner for nothing. This change keeps that and lets no real question disappear."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "The project registry was searched for the terms above.",
      "locator": "evidence:projects-read-20261226",
      "matchCount": 1,
      "matches": [
        {
          "ref": "needs-you-only-real-asks",
          "decision": "extend",
          "reason": "The same project as above, found there too."
        }
      ]
    }
  }
}
```

## Open questions

*(none)*
