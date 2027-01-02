---
title: "Needs-you Owner Source Adapters: Keep Every Real Ask When the Gate Turns On"
slug: "needs-you-owner-source-adapters"
author: "Echo (Design Standards)"
tier: 2
parent-principle: "Operator-Surface Quality"
parent-spec: "docs/specs/owner-needs-card-rules.md"
eli16-overview: "docs/specs/needs-you-owner-source-adapters.eli16.md"
lessons-engaged: "P20 Verify the State, Not Its Symbol (replay grounded in source records); P25 A Safeguard Must Leave a Benefit (unmigrated real asks keep today's working link; nothing is reduced to a count, per the Chief of Staff's 2026-11-30 ruling); Q4 a claim needs a carrier (wait kind and question writer are stored, not inferred)"
review-convergence: "2026-11-30T14:22:47.455Z"
review-iterations: 6
review-completed-at: "2026-11-30T14:22:47.455Z"
review-report: "docs/specs/reports/needs-you-owner-source-adapters-convergence.md"
related-work-review-sha256: bd44f43bfb3c1009165ce9edabcf6e0e612416a7f0ed4a8f0c3ede738fefff9b
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 9
cheap-to-change-tags: 0
contested-then-cleared: 7
approved: true
approved-by: "Echo (Design Standards), 2026-11-30 06:25 PT, after reading the convergence report: converged at the round cap with the final-round findings applied conservatively and the Apple app session's additive contract notes recorded; no constitution or protected-list change (CODEOWNERS paths untouched), so the agent approves; amends owner-needs-card-rules (426 retired) for the reason stated in section 1."
---

# Needs-you Owner Source Adapters: Keep Every Real Ask When the Gate Turns On

## Problem statement

Justin asked on 2026-11-29 at 16:46 PST: "What happened to the \"Needs You\" cleanup? I'm still seeing bad needs you items in the mac app" [source: telegram 141385/151830 2026-11-30]. The rule his 25 Nov 2026 messages set, as recorded in the approved parent spec (`docs/specs/owner-needs-card-rules.md`, Frontloaded Decisions, quoting topic 141385 at 13:08 PST): Needs you shows only real owner asks, meaning approvals, credentials and physical steps that only he can do.

The owner-admission gate from #3866 (flag `needsYou.ownerAdmission.enabled`; off when this was written, on for every agent since, see the maturation plan) enforces that rule as an allowlist. `createOwnerNeedsSourceProvider` (`src/server/ownerNeedsSources.ts`) returns a candidate only for `trust-requests`. For `health`, `repos`, `context`, `plans`, `chief-of-staff`, `workBoard` and `accounts` it returns `undefined` (diverted and counted); for every other source, including `attention` and `promises` from the composer itself, it returns `null` (dropped, not even counted). A replay of the owner's live list on the Studio at 2026-11-29 17:58 PT (13 rows, baseline saved as `.instar/state/handoffs/needs-rows-20261129-1758.txt`) showed the gate would remove the noise correctly (six Chief of Staff "looks done" cards, two repository-backup rows, three agent-coordination trust requests), but would also hide real asks: a Chief of Staff project "waiting on you" with a genuine question (`cos:waiting:…`, a row of the Chief of Staff), and a Work Board card awaiting the owner's approval tap (EVO-001, `wc_b473f0d3db7fa5ab`). A Mac Mini sign-in row is being checked by Machine Stewardship (due 2026-11-30 12:00). A fourth row ("A fix is waiting for your approval on GitHub") was judged real and corrected the same evening: its review had rejected both fixes, so approving would not merge them. That correction is adapter (a)'s first negative case.

The replay covered only the sources that had rows that evening. The owner composer (`src/server/needsRoutes.ts`) reads 20 sources: `attention`, `promises`, and the 18 entries of `NEED_SOURCES` (`dashboard/console/needs-model.js`). Several carry real owner asks by design and are also hidden by the gate today. The Chief of Staff decided on 2026-11-29 at 17:59 (msg cfd231e5): no flip until a row-by-row replay of live rows shows every real ask visible, with adapters built in a row, each with a negative case.

A real ask can only be admitted in place if the owner's device can finish it. Round 1 review established from the code which sources have a device-finishable route today: trust changes (existing adapter), code-owner GitHub approvals (#3824's Face ID route), Work Board taps (`work-card-tap` in the mobile write gate, `mobilePermissionsRoutes.ts`), document decisions (`documentPageRoutes.ts`, presence-signed), and Secret Drop credential consent (`ownerNeedsCredentialConsent.ts`, disposable adapter, no route yet). Authorization requests approve only by PIN; learned skills, spending, agent pairing, attention items, promises and feedback authority proposals have no signed device route.

## Terms used here

- **Chief of Staff**: Echo's coordinating session (`echo-chief-of-staff`); it sets priorities and dates for Echo's projects. **Project Alignment**: the session that checks each project against its purpose. **Jobs and Projects**: the session that owns project done-item routes.
- **msg <id>**: the id of a session-to-session message in the agent's message store, cited so the decision can be traced; **CMT-<n>**: a tracked commitment id in the agent's commitment registry.
- **The 426 contract**: today, with the gate on, an owner client that does not send `X-Instar-Needs-Contract: in-place-v1` receives HTTP 426 "update required" (`needsRoutes.ts`). This spec retires that response: such a client receives today's ungated list instead (§1).
- **Lease rows**: the Chief of Staff's own "paused until you check in" and "pauses within a day" rows (`cos:paused`, `cos:expiring`).
- All dates are 2026, Pacific time.

## Frontloaded Decisions

1. **Flip source by source** (Chief of Staff, 2026-11-30 00:41, msg 8df19d3e, answering my 00:40 question): on Thu the sources with in-place routes flip; known agent work and noise is hidden; every real ask from a source without a route stays exactly as it is today, with its exact working link, until its route lands. Each route has an owner and a date in this spec. The parent's aggregate count is used only for a source whose today-path is itself broken, and such sources are named to the Chief of Staff. No date moves.
2. **The gate stays an allowlist for migrated sources.** A migrated source's row is admitted only with exactly one typed action that the owner can finish in place and that the source verifies against its live request (`admitOwnerNeedsCard`). A migrated source never falls back to a link (#3866's `handoff` hold; the reason, a 19 Nov 2026 complaint that clicks did not match instructions, is recorded in #3824's description).
3. **Order and dates** (Chief of Staff cfd231e5 and cd0f63cd, latest times, each piece starts when the one before has its review): this spec by Tue 1 Dec 18:00 PT; (a) Wed 2 Dec; (b) and (c) Thu 3 Dec; then Project Alignment's replay and the Echo-only flip Thu 3 Dec evening; fleet default Fri 4 Dec. Route-building for unmigrated sources follows on the dates in the source table.
4. **The flip is gated on the replay** (cfd231e5, 8df19d3e, 693054b1), run on every installed decoder (§9). Thursday's flip hides proven non-asks for every client, including Justin's installed Mac and iPhone builds; in-place buttons follow when each client declares `in-place-v2`.
5. **Ownership split with Jobs and Projects** (agreed 2026-11-29 18:01, their CMT-2483, my CMT-2500): Design Standards owns the `chief-of-staff` dispatcher in `ownerNeedsSources.ts`, the "waiting on you" builder, and the gate review. Jobs and Projects owns the done-item drop candidate function, its sibling submit route and its wording; the dispatcher calls their function for drop rows and adds no logic. They define its input (row project key plus disclosure id) by Wed 2 Dec 18:00. Whichever lands second adds the shared composition test.
6. **"Looks done" confirmations are not owner asks** (Chief of Staff, 2026-11-29 16:58, msg 4ef061c4: they "aren't approvals, credentials or physical steps"). A Work Board `claims-done` card is different: an `owner-confirms` item needs the owner's `confirm-done` tap to finish the card (`work-board-asks.md` §5), so it is kept as today, with its link, until an in-place action can consume that exact claim.
7. **Negative cases are mandatory.** Each adapter ships with tests where the source row exists and must not be admitted, plus, for every adapter: a request that resolved since the row was built, a withdrawn ask, and a source read failure (which must report "could not check", not hide). Adapter (a)'s required negative case: a pull request whose review failed or requested changes, whose status is red, or that is held (Chief of Staff, 48e33db0).
8. **Older clients get the noise filter only** (Chief of Staff 693054b1). A client without `in-place-v2` receives schema 1: today's list minus proven non-asks, so an installed build never loses a real ask and Justin's Mac list is shorter from Thursday. The 426 update-required response is retired, amending the parent spec (§1).
9. **Template and presentation copy** is proposed by the source's owning project and reviewed by Design Standards before merge; the closed lists live in `OwnerNeedsCardAdmission.ts`.

## Decision points touched

- Admission of a migrated source's row — invariant; basis: enumerable-domain; evidence: the closed typed action union and presentation table in `OwnerNeedsCardAdmission.ts`, extended by this spec only with the listed keys; each adapter declares facts its source holds (an exact request id, a material hash, a record id); a raw row field, title or label is never authority.
- Source disposition (admitted, legacy, hidden) — invariant; basis: enumerable-domain; evidence: the closed source list read by the composer (20 sources, enumerated in the table below); a source not in the table is legacy, so nothing new is hidden by default. Known-negative facts hide a row; unknown facts make it legacy.
- Whether a row from a hidden-kind source is agent work or noise — invariant; basis: enumerable-domain; evidence: the source's own existing flag (`ownerAction === false`, `agentInternal`, `requiresUserAction === false`) or a stored kind (Chief of Staff wait cards' `mirror.waitKind === 'confirm'`, added by this spec; lease rows by their fixed keys; one-off trust operations by their stored change kind); no title or wording test.
- Code-owner approval is a real ask (adapter a) — invariant; basis: enumerable-domain; evidence: GitHub's records and the merge watcher's snapshot on the lease holder: an agent-authored PR whose only blocker is the owner's review, `reviewDecision` not CHANGES_REQUESTED, checks green, no hold, head equal to the bound SHA; known negatives hide the row; an unknown value (stale snapshot, non-holder read) leaves it legacy.
- A Work Board question or approval is a real ask (adapter b) — judgment-candidate. Floor: admit only (i) an open question whose principal is the owner's person key, whose server-stamped `writer` (added by this spec) is a session bound to the card's conversation or the project session that owns a Chief of Staff wait card, and which offers non-empty, distinct options, or (ii) a card whose folded state requires the owner's approval by the board's own rule, not agent-internal, bound to its current material hash. Arbiter for a Chief of Staff project marked `waiting-on-user` with no structured question: the project's own session, through the new Chief of Staff question action (§6), or the row stays as today. Conservative default: as today, never hidden.
- A sign-in needs the owner's physical step (adapter c) — judgment-candidate. Floor: admit only a relogin episode in state `waiting-operator-only` with failure class `phone-confirmation`; every other class with a recorded operator-only blocker stays legacy; an episode in automatic repair is hidden as agent work. Arbiter: Machine Stewardship, which owns sign-in repair. Conservative default: legacy.
- Flip readiness — judgment-candidate. Floor: the replay lists every live row with a real/not-real verdict grounded in the source record, a second read on every verdict, and its outcome on every installed decoder (§9); any real row lost, any row hidden without proof that it is not an ask, any 426 or empty answer, any count-only real row on schema 2, or any source not checked, blocks. Arbiter: the Chief of Staff (cfd231e5). Conservative default: no flip.

## Multi-machine posture

This spec adds two server-written record fields (Chief of Staff wait cards' `mirror.waitKind` and Work Board questions' `writer`), both carried by the existing replicated work-card-record journal (posture: replicated), and changes no source's read path. Posture of each adapter: proxied-on-read through the existing Needs-you composer on the serving holder, using the posture already declared per source in `NEED_SOURCE_POSTURE` (`src/server/needsRoutes.ts:85`). Locality:
- No adapter reads a machine-local source in place: Secret Drop, authorization requests, pairing invites and spending stay as today (their machine-local posture is unchanged and already declared in `NEED_SOURCE_POSTURE`).
- Adapter (a) is a lease-holder read: the merge watcher's snapshot is maintained on the lease holder (`NEED_SOURCE_POSTURE` 'shipping-approvals'); adapter (a) admits only there, and on any other machine the row stays legacy. It adds no state, so it needs no locality marker.
- The Chief of Staff question action (§6) writes only on the Chief of Staff lease holder, under its lease epoch; other machines refuse. Posture: lease-holder write, replicated through the work-card-record journal.
The flip changes no posture; the replay runs on the serving holder and records which machine answered.

## Related work

```related-work-json
{
  "observedAt": "2026-11-30T08:50:00Z",
  "paths": [
    "src/server/ownerNeedsSources.ts",
    "src/core/OwnerNeedsCardAdmission.ts",
    "src/server/needsRoutes.ts",
    "dashboard/console/needs-model.js",
    "dashboard/console/work-model.js",
    "src/core/ChiefOfStaffWaitCards.ts"
  ],
  "keywords": [
    "needs you",
    "owner admission",
    "ownerNeedsCandidate",
    "approval-batch",
    "code-owner approval",
    "Secret Drop",
    "work board ask"
  ],
  "semanticScope": "Source adapters that let genuine owner asks pass the Needs-you owner-admission gate.",
  "mergedLookbackHours": 192,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the Studio holder at 2026-11-30 00:00 PT: design-standards, instar-apps, instar-mac-app, instar-iphone-app, chief-of-staff, project-alignment are the related items; Jobs and Projects' done-item route is tracked as their CMT-2483.",
      "locator": "evidence:studio-projects-20261130",
      "matchCount": 2,
      "matches": [
        {
          "ref": "jobs-projects CMT-2483 done-item drop route",
          "decision": "extend",
          "reason": "Composes with adapter (b); ownership split agreed 2026-11-29 18:01."
        },
        {
          "ref": "instar-iphone-app / instar-mac-app",
          "decision": "reuse",
          "reason": "Installed builds already send in-place-v1 and render approval and credential actions; approval-batch support waits for the Jobs and Projects submit route."
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "docs/specs listing on origin/main 6e952d71b filtered for needs, owner-needs, work-board-asks.",
      "locator": "repo:docs/specs/",
      "matchCount": 2,
      "matches": [
        {
          "ref": "docs/specs/owner-needs-card-rules.md",
          "decision": "extend",
          "reason": "Parent design; its per-source admission table is this spec's starting inventory."
        },
        {
          "ref": "docs/specs/work-board-asks.md",
          "decision": "reuse",
          "reason": "Defines the structured owner question and approval records that adapter (b) reads."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --search needs in:title, open, 2026-11-30 00:50 PT.",
      "locator": "evidence:gh-pr-list-open-needs-20261130",
      "matchCount": 5,
      "matches": [
        {
          "ref": "#3824",
          "decision": "extend",
          "reason": "Adds pr, headSha, approveAvailable and the Face ID approve route that adapter (a) builds on; (a) is sequenced after it merges."
        },
        {
          "ref": "#3887",
          "decision": "set-aside",
          "reason": "Dark Work Board projection; not needed by (b), which reads existing card records. Its findings are tracked in CMT-2509."
        },
        {
          "ref": "#3869",
          "decision": "reuse",
          "reason": "Fleet default-on for the gate; follows this spec's replay gate."
        },
        {
          "ref": "#3884",
          "decision": "reuse",
          "reason": "Browser credential grant for exact owner requests; relevant to the later Secret Drop route (target Wed 9 Dec), not to Thursday's scope."
        },
        {
          "ref": "#3829",
          "decision": "set-aside",
          "reason": "Lease-checked durable writer for Needs-you owner decisions (dark). This spec's only durable writes are a Chief of Staff question appended to the existing work-card journal by the server writer under the Chief of Staff lease epoch, with an idempotency key and expected-state check; it reuses that journal's append path and does not need #3829's decision writer. Its append guarantees should be compared when the question action is built."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state merged --search merged:>=2026-11-22 needs.",
      "locator": "evidence:gh-pr-list-merged-needs-20261130",
      "matchCount": 3,
      "matches": [
        {
          "ref": "#3866",
          "decision": "extend",
          "reason": "The gate, admission function and trust adapter this spec adds sources to."
        },
        {
          "ref": "#3882",
          "decision": "reuse",
          "reason": "Dashboard reads the server Needs-you projection, so adapters reach the dashboard without client changes."
        },
        {
          "ref": "#3708",
          "decision": "reuse",
          "reason": "Agent-internal cards already stay out of Needs-you; adapter (b) keeps that rule."
        }
      ]
    },
    "project-registry": {
      "coverage": "partial",
      "evidence": "Studio /projects read; the native app repos are private and not readable from the M5.",
      "locator": "evidence:studio-projects-20261130",
      "limit": "Private app repositories were not searched; the Apple app session confirmed client support in writing (msg 6e304b6e).",
      "matchCount": 0,
      "matches": []
    }
  }
}
```

- #3866 (merged): the gate, admission function and trust adapter. Extended here, not replaced.
- #3887 (open, released to the ordinary line): a dark Work Board owner-decision projection (`ownerStartDecision`, a checked owner lane). Compared on 2026-11-30: its predicate moves a card out of the owner's waiting lane when a verified owner decision is absent; (b) needs the opposite question (does this card require the owner's approval now?), which the board's own folded approval rule already answers, so (b) uses that rule and shares no predicate with #3887. CMT-2509 records that #3887's three review findings are fixed before it is activated.
- #3824 (open, mergeable): code-owner pull request rows gain `pr`, `githubUrl`, `headSha`, `approveAvailable`, and a Face ID approve route. Adapter (a) builds on it and is sequenced after it merges.
- #3869 (open, conflicting draft): fleet default-on for the gate. Adds no sources. It follows this spec's replay gate.
- Jobs and Projects' done-item drop route (CMT-2483, spec section due Wed 2 Dec): composes with (b) as described in Frontloaded Decision 5.
- `docs/specs/owner-needs-card-rules.md` (approved): the parent design; its source table is the starting inventory.

## Proposed design

### 1. Dispositions, the noise filter and client support

`createOwnerNeedsSourceProvider` returns, for every row, one of three results: a candidate (admit in place), `undefined` (hidden: proven agent work, finished, or a known non-ask), or a new `{ legacy: true }` (kept as today: the source is not migrated for this kind of row, or a fact the adapter needs is unknown). `null` is retired. A test asserts every one of the 20 composer sources has a declared disposition, and that an unknown future source defaults to legacy.

Known versus unknown: a fact that is known and negative (a PR whose review failed, a resolved or withdrawn request, a `confirm` wait) hides the row; a fact that only fails to prove an ask (a question from a bearer or other-conversation writer) keeps the row as today, never hides it; a fact that is unknown (snapshot missing or too old, a record that cannot be read) keeps it as today. A source whose read fails entirely is reported in `couldNotCheck` by name, exactly as today; it is never reported as empty.

Two layers, by client (Chief of Staff, 2026-11-30 00:48, msg 693054b1: "hiding what isn't an ask needs no new button, so do that server-side for every client Thursday"):

- **Noise filter, every client, Thu.** With the flag on, a client sending `X-Instar-Needs-Contract: in-place-v1` or no contract header receives schema 1, the format installed builds decode today, built by the legacy composer path (the flag-off path: its grace period for a failed source, its non-raw source reads, `combineNeeds` and its status notes) with the provider run on each source row before `combineNeeds`; a combined row is removed only when every row it merges is hidden. A test proves the schema 1 answer with no hidden rows is byte-identical to today's flag-off answer. Nothing else changes for these clients: every real ask and anything unsure keeps its current row and link, nothing answers 426, and no schema 2 row is ever sent to them. Counts and pages cover the remaining rows. This amends the parent spec (`docs/specs/owner-needs-card-rules.md`, Verification and rollout), which required a downgraded client to receive an update-required status: that 426 response is retired, because it would hide every real ask from an installed build.
- **In place, `in-place-v2` clients.** A client sending `in-place-v2` receives schema 2: admitted rows with typed actions, legacy rows marked `legacy: true` with their existing link actions and a parser hint, hidden rows absent. Every ask the native app would otherwise hide in schema 2 (its own attention and health panels, pending action approvals) is present as a legacy row and counted once. The server recognises `in-place-v2` before the flag can be switched on; cursors are bound to the contract; the page digest covers legacy, title and options as well as id and action.
- The console strip gains `in-place-v2` in this spec's first build piece (Design Standards). The Mac and iPhone apps gain it through the Apple app rebuild session: reviewed source targeted for Wed 2 Dec 18:00, ship date after the Identity project clears that session's signing hold (its messages 702e61b9 and d9fef242). Until then Justin's Mac app shows the shorter schema 1 list. The installed iPhone builds also add their own health and attention rows and pending action approvals from separate status reads (not the Needs-you list), so on an installed iPhone health and attention noise remains until its `in-place-v2` build; this can leave noise, never lose an ask, and the status reads themselves are not changed here (Apple app session, fb124a80). The sample response freezing this contract is in the appendix, due to that session Tue 1 Dec 12:00.

### 2. Source table

| Source | Disposition with the gate on (for in-place-v2 clients) | Route for legacy asks: owner, date |
| --- | --- | --- |
| attention | legacy (no ownership field exists on grouped attention rows; it is an explicit replay item) | Design Standards: owner-action field on attention items plus a device route, own spec, target Fri 11 Dec |
| promises | legacy | Design Standards: device route for a promise waiting on the owner, own spec, target Fri 11 Dec |
| health | hidden when `ownerAction === false`; otherwise legacy | Machine Stewardship: physical-step templates, target Fri 11 Dec |
| repos | hidden (agent work) | (none) |
| merging | hidden (agent work) | (none) |
| shipping-approvals | adapter (a) on the lease holder; known negatives hidden; unknown facts legacy | (a), Wed 2 Dec |
| feedback | the GitHub-approval todo hidden only when every PR in its `prs[]` has a shipping-approvals row (same PR and head) that survives in the same read; otherwise kept as today; every other operator todo legacy | Design Standards: device routes for feedback authority proposals, own spec, target Fri 11 Dec |
| accounts | adapter (c) for `phone-confirmation`; hidden while repair is automatic; other operator-only classes legacy. The hands-off rule in section 7 also applies. | Machine Stewardship: templates or routes for other classes, target Fri 11 Dec |
| agents | legacy | Design Standards: verified-sender pairing invite device route, own spec, target Thu 10 Dec |
| trust-requests | existing adapter; one-off operations hidden (agent coordination) | (done) |
| approvals | legacy | Design Standards: device-signed approve route for authorization requests, own spec (a new trust mechanism), target Tue 8 Dec |
| plans | legacy | Design Standards: device route for a named plan decision, own spec, target Fri 11 Dec |
| chief-of-staff | `confirm` waits and lease rows hidden; `answer` waits through (b) when the wait card carries a qualifying question, else legacy | (b), Thu 3 Dec; Jobs and Projects' drop route, Thu 3 Dec |
| workBoard | (b) for cards whose folded state needs the owner's approval and for qualifying option questions; agent-internal hidden; `claims-done` kept as today; everything else legacy | (b), Thu 3 Dec |
| document-decisions | legacy | Design Standards: a document decision action using the document route's own ids and choice semantics, own spec, target Wed 9 Dec |
| secrets | legacy | Design Standards: a recorded addressee field proving an agent-minted request is for the owner, plus the credential consent route, own spec (a new trust mechanism), target Wed 9 Dec |
| spending | legacy | Design Standards: device route, own spec, target Thu 10 Dec |
| skill-learning-proposals | legacy | Design Standards: device route, own spec, target Wed 9 Dec |
| learned-pending | legacy | Design Standards: device route, own spec, target Wed 9 Dec |
| context | hidden when `requiresUserAction === false`; otherwise legacy | (none) |

The route dates are targets. Each route that adds an approval surface gets its own spec and review (a new trust mechanism is its own spec), and each is recorded as its own commitment after this spec converges.

### 3. Changes to `OwnerNeedsCardAdmission.ts`

- Presentation keys added: `code-owner-approval`, `work-card-approval`, `work-card-question`, `subscription-signin-phone`. Copy is fixed per key (Frontloaded Decision 9). Schema 2 adds two row fields: `presentation` (the key) and, for `work-card-approval`, `work-card-question` and `subscription-signin-phone`, a typed `detail` object (schema 1's `detail` stays a string or null). The `detail` object carries the untruncated card title, `titleHash`, the question text where there is one, and `cardRead`, the path of the card's existing read that the client fetches for the full disclosure before signing (§6), shown as quoted data (not copy). The console heads such a row with fixed words and that title in quotation marks (Approve “…”, Answer a question about “…”, and the same for a `code-owner-approval` and its pull request title), only when the detail and the action name the same card or change. Row ids keep today's row keys (for example `work:wc_…`). A schema test checks the appendix sample against what the server emits. These fields exist because the owner must see what they approve and the Work Board tap proof binds the title (`titleHash`, `workBoardRoutes.ts` `performOwnerTap`).
- A new action kind `{ kind: 'answer', cardId, questionId, options, titleHash }` (cardId is required: the signed `work-card-tap` line binds it): a choice among the question's fixed options. Executed through `work-card-tap` `answer`. Free-text questions are not admitted (legacy).
- The `instructions` template becomes a closed map of template key to fixed steps; `update-instar-phone` keeps its steps; `subscription-signin-phone` is added. Admission calls `verifiesCurrentOwnerRequest` for every kind, including instructions.
- Request ids fit `^[A-Za-z0-9_.:-]{1,200}$`: `pr:<n>:<headSha40>` (repo bound in the verifier from the merge watcher's state); the existing question record id `wc:<cardId>:q:<rnd>`; `card:<cardId>:approve:<materialHash>`. A test sends every adapter's candidates through `admitOwnerNeedsCard`.

### 4. Provider input, read budget and caching

The provider receives the raw row (including `board`, `covers`, `serverOwned`) and the source results this read already fetched. Adapters make no per-row loopback or GitHub call: they check the in-request snapshot, and execution routes re-check live, as today. This keeps the parent's budget (ten seconds end to end, eight concurrent source checks, 500 candidate checks); overrun keeps the affected rows as today and names the source in `couldNotCheck`. The Work Board source is read in full for the owner projection (every card in the waiting lane, not the Home builder's `softOpenCards` cut), paged through the parent's resumable continuation: a bounded read reports a lower-bound count and returns the continuation, and the client follows it until the source is exhausted, so a card past the budget is reached on a later page rather than lost (test: the only real ask at candidate 501 appears after following the cursor through the console client). Schema 1 clients keep today's projection of the board unchanged, including its existing overflow summary.

To bound the standing cost of polling clients, the gated path keeps a per-principal source snapshot for the existing `NEEDS_CACHE_MS` window and re-runs admission on every serve. The cached snapshot feeds display only; a row whose request resolved inside the window can still show, and its tap is refused cleanly by the execution route's live check (tested). Sources feeding instruction rows (relogin records) are re-read on every serve, never served from the cache (parent rule: a cache hit never substitutes for the ownership read before sensitive instructions).

### 5. Adapter (a): code-owner approvals

The merge watcher's snapshot on the lease holder (#3824) gains, per entry, `reviewDecision`, a checks summary, hold state, the PR author, and the snapshot's capture time. The adapter admits an entry when the PR is agent-authored, its only blocker is the owner's review, `reviewDecision` is not CHANGES_REQUESTED, checks are green, it is not held, and the snapshot is younger than twice the merge watcher's tick interval (one tick plus one tick of grace, so ordinary tick jitter does not flip rows). Known negatives (changes requested, red, held, not agent-authored) are hidden; a stale snapshot or a non-holder read is legacy. Action `{ kind: 'approval', requestId: 'pr:<n>:<headSha>' }`, presentation `code-owner-approval`, executed by #3824's Face ID route, which re-runs its live precheck.

### 6. Adapter (b): Work Board and Chief of Staff

- **Wait kind is stored.** The Chief of Staff wait-card writer (`ChiefOfStaffWaitCards.ts`) records the wait kind it already computes (`confirm` or `answer`) in the card's server-written `mirror` (`mirror.waitKind`), on every sync branch including brief-only edits, so cards that already exist are backfilled. `confirm` waits are hidden.
- **A project can put its question on its wait card.** Chief of Staff wait cards are server-owned, and `setWaitingOn` refuses every writer but the in-process server writer (`WorkBoardService.ts` `serverOwnedBlocks`). This spec adds a Chief of Staff protocol action, `POST /chief-of-staff/projects/:conversationKey/question` (body: question text, options), accepted only from a session whose binding names that project's conversation. The server writer then records the question on that project's wait card, stamped `writer: { via: 'project-session', conversationKey }` from the caller's binding; a new question supersedes the project's own open one with a fixed reason, and text and options use the store's existing limits (`SCHEMA_MAX`). The action runs only on the Chief of Staff lease holder, under the same lease-epoch check as the wait-card sync; elsewhere it refuses with "not the holder" and never forwards or writes locally, so the binding it checks is always that of a session running on the holder. A project whose session runs on another machine cannot use the action, so its "waiting on you" row stays as today (fail-safe); the replay labels such rows "question not writable from this machine" rather than counting them as an adapter gap (test: a call on a non-holder, and a call claiming a binding it does not hold, are refused). That limit still stands: no machine-to-machine forward exists. A signed forward that records the originating machine id in `writer` was proposed here for 11 December 2026 and was not built. It was tracked as commitment CMT-2655. The December 8 triage found no current harm, and the tracker recorded the withdrawal on December 9, 2026; it is to be reopened if a question from another machine is lost. It requires a current open `answer` wait episode, binds the question to that episode's reference (`mirror.waitRef`), and refuses otherwise. The call carries an idempotency key, the expected wait episode, and the expected current question id (or none): it is applied only if both still match; an exact retry with the same key returns the original question id and writes nothing; a mismatch is refused, so a lost acknowledgement can never replace a question the owner is answering. The expected-state check, the lease-epoch fence and the idempotency record are applied at the durable journal append itself, not before it, so a takeover or restart between append and acknowledgement returns the recorded original id (test: restart after append, before acknowledgement; takeover between check and append) (tests: a call from a non-holder; a call against a cleared wait; an exact retry; a stale expected question id).
- **Writer is stamped, never supplied.** Work Board `waiting-on` records gain a server-stamped `writer`: `{ via: 'session', conversationKey }` for a memory-scoped session bound to the card's conversation, `{ via: 'project-session', conversationKey }` for the protocol action above, `{ via: 'bearer' }` otherwise. The route discards any client-supplied `writer`; the record validator accepts only these shapes; replicated records carry the field as written. Questions written before the field exists are legacy, never admitted.
- **What the owner sees before signing.** Work Board §4 requires the carrier, the links with hosts, every done item with its certification rule, the `outward` flag in words, and for a question the question and recommendation. An admitted approval or answer row does not carry that disclosure inline: the client fetches the card's existing read (`GET /work-board/cards/:id`) and shows it before the tap, exactly as the board's own tap screen does, and the server's tap route re-checks the material hash it covers. A row whose card read fails is not offered for signing.
- **Admitted:** an open question whose principal is the owner's person key, whose writer is a session or project-session bound to that card's conversation or project, and which offers options (non-empty, distinct, non-blank) — action `answer`; or a card whose folded state requires the owner's approval (`needs-approval` by the board's own rule, `work-board-asks.md` §4, under whichever policy is set), not agent-internal, bound to its current material hash — action `approval`, executed by `work-card-tap` `approve`. Accepted risk: an agent that creates many cards needing approval puts them all on the owner's list, exactly as the board's waiting lane already does today; the noise answer for that is the board policy itself (the pending "outward-only" trust request is shown in place).
- **One row per card.** The `workBoard` case decides each card. A Chief of Staff `waiting` row is suppressed only after its card's row has been classified and survives in the owner projection (admitted or as today); otherwise the Chief of Staff row stays as today.
- The two motivating rows: EVO-001 (`wc_b473f0d3db7fa5ab`, `needs-approval`) is admitted as an approval; the 142440 wait card has no question today, so it stays as today until its project uses the protocol action.
- Negative cases: a `confirm` wait (including baseline rows 6-12, on cards that already exist); an `answer` wait with no question (kept as today); a bearer body carrying a forged `writer` (stamped bearer, not admitted, still present on schema 1); a question from a session bound to another conversation (not admitted, kept as today); a free-text question; a question with duplicate or blank options; an approval card edited after the row was built; an agent-internal card; two open questions on one card.

### 7. Adapter (c): sign-in on the owner's phone

Both filtered owner lists omit sign-in requests, including missing local logins, for an account with a current, sourced hands-off mark. A combined notice qualifies only when every copy names that account and matches its computer. The mark covers the account on every computer. After a takeover the answering computer’s own record counts. Each computer that can answer needs the mark.

An absent or unreadable record supplies no marks, even if an earlier copy is available. If only the end date is unreadable, the row stays hidden until the entry is repaired. The reader reports this in `badExpiry`. Removing the mark or reaching a valid end date restores the usual rules on the next read. The separate rules for automatic and completed repairs still apply.

Admit a relogin episode in `waiting-operator-only` with failure class `phone-confirmation` for a named account and machine, with template `subscription-signin-phone` ("Approve the sign-in request on your phone, then wait here"); its `detail` carries the verified account display name and machine name so the owner can match the prompt. If more than one such episode is pending at once, all of them stay as today, since the owner could not tell the prompts apart (test: two concurrent episodes). Its verifier re-checks the pooled relogin record in this read's snapshot; the row retires when the episode leaves `waiting-operator-only`. Negative cases: an episode in automatic repair (hidden); a different failure class (legacy); an episode that resolved between reads.

### 8. Document decisions and Secret Drop stay as today

Round 5 review showed neither can be admitted in place safely on Thursday. Document decisions need their own action shape (the document route's `docId`, `decisionId` and choice semantics, which a Work Board `answer` cannot carry). Secret Drop has no recorded addressee: the agent's own credential asks are minted with the agent key (`master`), and `owner-phone` mints are the owner asking someone else, so neither proves an ask for the owner. Both stay as today, with their links, until the dated routes in the source table land.

### 9. The replay

Project Alignment owns the replay. A new read-only route on the serving holder, `GET /needs/owner-admission/replay`, callable only by the agent's own bearer token, builds the gated provider whatever the flag says, and evaluates device-bound sources under a distinct `replay-owner-device` principal kind that no challenge, disclosure mint, execution route or `signedOwnerFor` accepts (a test proves each refuses it). It uses one composer input for every projection, reads every source in full (including every Work Board card, reconciled by card id against each rendered page), exhausts continuations, and returns per row and per client contract: source, row id, disposition (admitted, kept as today, hidden, could not check) and the facts used, with request ids, disclosure ids and credential labels removed. It never writes the cache, the flag or any source.

Every live row gets a real/not-real verdict grounded in its source record, and the Chief of Staff gives an independent second read on every verdict. The replay is rendered through each installed decoder: the console strip, the Mac app 152 and the iPhone app 148/149 (schema 1), and the console's `in-place-v2` strip (schema 2). The server cannot run the native decoders, so the Apple app rebuild session supplies decoder fixtures from those builds' parsing code before the replay; the console decoders run directly. The iPhone replay includes the rows the installed app adds from its own status reads (health, attention, action approvals), not only the list decoder. Pass conditions:
- Every surface: no real row lost; nothing answers 426; coverage complete (a source that could not be checked blocks). An empty list is correct only when coverage is complete and every row today's list had is verified hidden; an empty list for any other reason blocks (tested separately from a failed source read).
- Schema 1 surfaces: every row the provider hides is proven agent work, finished, or a known non-ask; anything unsure stays.
- Schema 2 surfaces, additionally: no real row reachable only through a count.
Rerun immediately before the flip.

## Appendix: frozen `in-place-v2` sample response

Frozen for the Apple app rebuild session by Tue 1 Dec 12:00 (shape; values illustrative):

```json
{
  "schemaVersion": 2, "complete": true, "count": 5,
  "items": [
    { "id": "work:wc_b473f0d3db7fa5ab", "source": "workBoard", "presentation": "work-card-approval",
      "title": "Approve a card before the agent starts", "why": "The agent needs your approval to start this work.",
      "detail": { "cardTitle": "Stop duplicate and short-lived facts from filling the saved memory list (EVO-001)",
                  "titleHash": "<sha256 of cardTitle>", "materialHash": "<current material hash>", "cardRead": "/work-board/cards/wc_b473f0d3db7fa5ab" },
      "action": { "kind": "approval", "requestId": "card:wc_b473f0d3db7fa5ab:approve:<materialHash>" } },
    { "id": "work:wc_ddb230fb7f79c504", "source": "workBoard", "presentation": "work-card-question",
      "title": "Answer a question about your project", "why": "The project needs your choice to continue.",
      "detail": { "cardId": "wc_ddb230fb7f79c504", "cardTitle": "<untruncated card title>", "titleHash": "<sha256 of cardTitle>",
                  "question": "<full question text>", "cardRead": "/work-board/cards/wc_ddb230fb7f79c504" },
      "action": { "kind": "answer", "cardId": "wc_ddb230fb7f79c504", "questionId": "wc:wc_ddb230fb7f79c504:q:<rnd>", "options": ["A", "B"], "titleHash": "<sha256>" } },
    { "id": "account:<key>", "source": "accounts", "presentation": "subscription-signin-phone", "template": "subscription-signin-phone",
      "title": "Approve the sign-in on your phone", "why": "Only you can approve this sign-in.",
      "detail": { "account": "<account display name>", "machine": "<machine name>" },
      "action": { "kind": "instructions", "steps": ["Open the sign-in prompt on your phone.", "Approve it.", "Wait here; this item clears by itself."] } },
    { "id": "pr:3824", "source": "shipping-approvals", "presentation": "code-owner-approval",
      "title": "Approve a change only you can approve", "why": "These files need your review before the change can merge.",
      "detail": { "pr": 3824, "headSha": "<headSha40, equal to the requestId's>", "prTitle": "<title>", "prSummary": "<summary>", "githubUrl": "https://github.com/<repo>/pull/3824/files", "approveAvailable": true },
      "action": { "kind": "approval", "requestId": "pr:3824:<headSha40>" } },
    { "id": "<today's row key>", "source": "approvals", "legacy": true, "parser": "legacy-v1",
      "title": "<today's title>", "why": "<today's text>", "action": { "kind": "href", "href": "#/people/mandates?s=waiting" } },
    { "id": "<today's attention row key>", "source": "attention", "legacy": true, "parser": "legacy-v1", "askId": "<the attention item's id>",
      "title": "<today's title>", "why": "<today's text>", "action": { "kind": "attention" } },
    { "id": "approval:<purpose>:<actionKey>", "source": "action-approvals", "legacy": true, "parser": "legacy-v1",
      "title": "<today's title>", "why": "<today's text>", "action": { "kind": "action-approval", "purpose": "<purpose>", "actionKey": "<actionKey>" } }
  ]
}
```

Contract details settled with the Apple app session after convergence (its message 0d5d4e57), all additive fields:
- The code-owner row's `detail` carries `pr`, `headSha` (equal to the request id's), `prTitle`, `prSummary`, `githubUrl` and `approveAvailable`; the app offers no approve button without `prTitle`, `githubUrl` and `approveAvailable: true`, and a machine that cannot record approvals sends the row as legacy.
- A legacy attention row carries `askId`, the attention item's id, so the phone opens its own attention panel exactly as today; legacy health rows carry a working link.
- A legacy pending action approval keeps its typed action `{ kind: 'action-approval', purpose, actionKey }` with id `approval:<purpose>:<actionKey>`, so the Face ID card survives; the composer's `toItem` maps that kind explicitly instead of to `attention`.
- `cardRead` is checked by the client to equal `/work-board/cards/<cardId>` and is not followed as an address; devices read `/mobile/work-board/cards/<cardId>`.
- Card and answer rows need no `ownerAction`; trust (`tr-`) and other instruction rows still carry it.

Errors on submission, unchanged from the Work Board tap route: `409 stale-card` (the card's hash, claim or question changed; the client re-reads the row) and `409 question-replaced` (names the replacement question; the client shows it). Option-only rows: the server never sends an `answer` row whose options are empty, duplicated or blank; v2 clients submit only an option exactly as the fresh row lists it and re-check the row before signing. The tap route itself still accepts any signed answer text, because the owner may write their own answer on the card screen (Apple app session, d9fef242). The `template` key sits outside the two-key `instructions` action. On a Mac without Touch ID, an in-place approval or answer says to use the iPhone; legacy rows keep their link there.

## Verification and rollout

- Unit: each adapter's admit, hidden (known-negative) and legacy (unknown) cases; the disposition test over all 20 sources; every candidate through `admitOwnerNeedsCard`; `mirror.waitKind` backfill on open wait cards; the `writer` stamp for session and bearer writes.
- Integration: the composer with a mixed live-shaped fixture through `GET /needs` and signed `GET /mobile/needs` for `in-place-v1` and no header (schema 1: today's list minus proven non-asks, never 426) and `in-place-v2` (schema 2, gated); a legacy row visible with its link on the console strip; an approval and an option answer admitted through the gate succeeding end to end through the phone `work-card-tap` route; the replay route (read-only: cache and flag unchanged; a team member's device refused; the `replay-owner-device` principal refused by every challenge and execution route; no request or disclosure id in its output).
- E2E: the feature is alive with the flag on and off.
- Ladder: the composer emits `negotiated-owner-read` on each in-place-v2 owner read and `owner-ask-preservation` on each replay with zero lost real asks; a new `owner-ask-lost` metric with `role: harm` and threshold 0 is added to `needsYou.ownerAdmission` in `src/data/feature-ladders.json`, recorded on every replay.
- A forged `writer` in a request body is stamped `bearer`; a Chief of Staff question through the new protocol action from the bound project session is admitted, from any other session refused.
- Rollback: flag off restores the old list for every client; the two new record fields are additive and ignored by older readers.

## Maturation plan

- **ladder:** needsYou.ownerAdmission
- **test-agent-live:** a throwaway agent seeded with one live-shaped row per source and every named negative case, read through the real `GET /needs` and signed `GET /mobile/needs` for schema 1 and `in-place-v2`; passes when every admit row is admitted, every proven non-ask is hidden, every other row is unchanged, and the replay route reports zero `owner-ask-lost`.
- **dev-agent-live:** Echo only, flag on after Project Alignment's replay passes on every installed decoder; the ladder metrics `negotiated-owner-read` and `owner-ask-preservation` each record events in the soak window and `owner-ask-lost` stays at 0; the replay is rerun on real rows before graduation; a lost real ask sends it back.
- **fleet:** #3869's default-on, after Echo's rung passes and a second replay, with the same `owner-ask-preservation` requirement as the development step (at least one sample in seven days). With the filter on, the replay records counts only when all three projections are complete, every omission has a reason and neither format hides a card waiting on the person. The sample cannot establish whether each reason was right. The daily review and Instar Benchmark still check that.
- **graduation criterion:** zero `owner-ask-lost` across every replay in the soak, every installed decoder passing, and the Chief of Staff's flip decision recorded.
- **dark-window:** over. The flag is on for every agent: a missing value counts as on, and only an explicit `false` turns it off. A replay on one agent's real list left no row out without a reason, and a case with a server on which nothing is set keeps every real question in both list formats. The `accounts` row above holds as written: a sign-in is hidden only while the repair on its machine is set to `unattended`; when it is off, only watches, asks first or was not reported, the sign-in stays in the list. Section 7 also covers accounts marked hands-off.

## Open questions

*(none)*
