---
title: "Chief of Staff measured done items: technical work stays with agents, personal decisions stay with the owner"
slug: cos-measured-done-items
author: echo
parent-principle: "Signal vs. Authority"
eli16-overview: docs/specs/cos-measured-done-items.eli16.md
origin: "Chief b7ef1a81 (tracker correction assigned to echo-needs-you-only-real-asks, 2026-12-20); design reviews 3831b106, 0f804df0 and 9eba62aa from echo-jobs-projects-and-one-source-of-truth; revised rule 114d9f19 (accepted for specification). Trigger: projects telegram:61449 and telegram:9210 were raised to the owner as 'looks done and needs your OK' while their remaining item is measurable technical work that is not done."
tier: 2
design-review: "Jobs and Projects design review only (agent message 4867351e-9a38-4441-adbc-362d0fbd64dd from echo-jobs-projects-and-one-source-of-truth, 2026-12-20 18:34 PST), on spec sha256 a9fd3596be77dc4caa305dc9757c032dce8eed05cb71e102df5c55a94b4db50b. It authorizes implementation and normal independent checks; no owner tap, rollout, grants or settings changes."
review-convergence: "2026-12-21T05:35:18.746Z"
review-iterations: 17
review-completed-at: "2026-12-21T05:35:18.746Z"
review-report: "docs/specs/reports/cos-measured-done-items-convergence.md"
related-work-review-sha256: af65cd9fd0f3f53ff095aca3a63a99c20d875cd472660a996a8c64e39b3412f4
cross-model-review: "degraded-all-rounds"
cross-model-review-reason: "scripted codex-cli call returned degraded:timeout in ~5s every round (script defect); direct codex exec gpt-6.2-astra reads in rounds 4, 5, 7, 8, 9, 10, 11 recorded in the report"
single-run-completable: true
frontloaded-decisions: 6
cheap-to-change-tags: 0
contested-then-cleared: 0
approved: true
approved-by: "echo (agent approval, Rule 82: not a constitution or protected-list change), on Jobs and Projects reviews 4867351e, d6124309, 9f54d07c, 4b4297f6, 98ad2e7f, 569f33e8, c4baa692, 7902a0a2, 0a471634, 948af216, df0e1379, 260cde39, 42b25b63 and a7ddc88d, and Chief rulings 26621147, acbfb687, 5f5c8f99, dcacc18f and ac12a2ef (protection by default), after convergence round 17 on 2026-12-21. No live action, classification, designation, message to the owner or setting change is authorized by this approval."
---

# Chief of Staff measured done items

## 1. Problem

A bound project's done list has `deterministic` items, which are checked from records, and `judgment` items. Every judgment item carries `certify`, and both bindings in question use the default, `owner-confirms`. In `ChiefOfStaffLoop.checkProject`, once every deterministic item passes, the project becomes a done candidate and every judgment item pends on the owner (`verdict = 'waiting-on-user'`). `waitKindOf` in `ChiefOfStaffWaitCards.ts` then makes the wait `confirm`, and `composeWaitCard` titles it "<project> looks done and needs your OK" for any judgment item. The loop's own comment says "`certify: agent-may-certify` is accepted by the schema but is not yet honoured here."

So two projects reached the owner as "looks done" when they are not done:

- telegram:61449 (Agent Management), item b: "No machine shows a pile-up of leftover sessions for a week." It has 0 of 7 consecutive clean days.
- telegram:9210 (Threadline), item b: "A live test with Scout shows every message in the right topic." No verified record of the Scout retest was found. We cannot establish that it never ran.

The only write to a binding (`POST /chief-of-staff/projects`) is behind the owner's PIN tap. No agent can correct the binding, and an agent rebind would be owner impersonation. The board correctly refused a withdrawal (409) because the tracker owns both cards. The asks reached the owner through the Chief of Staff wait cards on the Work Board and Needs You.

An earlier, unmerged draft on this branch accepts an `agent-item-report` with no designation and floors the project to `moving` (`activeAgentNotMet`, the `agent-not-met` floor, `AGENT_ITEM_EVIDENCE_MAX`). This change deletes that path: the store will refuse a report without `assignmentId` and `generation`, and the fold will ignore any such record.

The binding cannot tell technical work apart from a personal decision. Item b on both projects is `judgment` + `owner-confirms`, exactly like the items of the four personal-decision projects (telegram:137342, 128732, 134088, 136110). So neither the Chief nor the project session may decide eligibility alone, and free text plus an expiry is no guard.

## 2. Rule

### 2.1 Roles, enforced on the server (Chief 5f5c8f99)

| Act | Who may do it | How the server knows |
|---|---|---|
| **Designate** a judged item as measurable technical work: one measurable condition, `firstReportBy`, `expectedBy`, why it is technical, and one named non-author review | The Chief of Staff's session only | The caller's conversation (below) is the Chief of Staff root conversation (`rootConversationKey()`), checked with `bindingNamesConversation`. |
| **Record the review** that the designation names | A session in a conversation other than the Chief of Staff root and the project's conversation | A place-bound route writes a `measure-review` record. The server stamps the caller's conversation (below) as the reviewer's; a body field never names it, and an agent-message sender name is never used, because `/messages/send` takes `from.session` from the caller (`MessageRouter.markUnverifiedSender`). The record is a fact about which conversation agreed, never proof of independence (§2.3 check A). |
| **Send the move notice** to the owner: one plain line in the owner's conversation naming the item, why it moved, and a one-tap restore; one message may name several items, each with its own restore | The Chief of Staff's session only (no other agent messages the owner about it) | The server builds the notice and its restore action; `delivered: true` is written only from the messaging layer's receipt for that exact message to the owner's conversation (§2.3 check B). |
| **Report** on a moved item: `not-met` or `met`, both with evidence | The project's own session | The caller's conversation (below) is the project's (the same check as the project question). |
| **Restore** ("this is my decision") | The owner only | The one-tap restore in the notice, or the Projects page button (Face ID in the app) |
| Check a personal item; final close | The owner only | Unchanged: the existing owner item-checks and Finish / Confirm-done |

**The caller's conversation.** The server reads it, never the request body. A session with a limited audience holds a scoped token, and its place binding is the answer. Every other session, the Chief of Staff's included, holds the full agent key, which names nobody. It sends the id and the name the server gave it at launch (`X-Instar-Session-Id`, `X-Session-Name`). Both must match one session running on this machine, and the live session of that name must still carry that id. The conversation is then read from the server's live topic registry, where the session and its topic must name each other (`src/server/callerConversation.ts`). Any other credential (a dashboard session, a signed link), the key alone, a mismatched id and name, a reused name, an ended session, or a released or handed-on topic is refused (403). This records who acted and does not prove it: one of Echo's sessions could send another's values. For an item that moves, the owner's notice and one-tap restore cover that; the other writes carry no notice, and none of them takes an item off the owner's list by itself.

A body field never names the writer. There is no reviewer appointment and no grant by another conversation: the Chief designates, and a named review is recorded beside it. That review is a record of who looked, not an independence guarantee (Echo's sessions share one OS user and one agent key, so the server cannot prove which mind acted); the owner's notice and one-tap restore are the safeguard.

**Protected by default (Chief ac12a2ef, Jobs and Projects 7902a0a2).** Every judged item is protected until it is positively classified as technical. Only these four things together move an item: a classification of technical work, a reviewed designation, a confirmed notice, and a working restore.

| Protection | Enforced by the server | Depends on review |
|---|---|---|
| An item with no classification, or only an inconclusive one, never moves | yes: designation 409 `not-classified-technical`; the fold keeps it in state 2 | no |
| An item with any `personal` or `ambiguous` classification never moves on that checkRef, even after a later technical proposal | yes: designation 409 `personal-judgment`; the fold keeps it in state 2 | whether the classifier judged the item rightly |
| An item the owner marked `personal: true` never moves | yes: same refusal, whatever is recorded | no |
| A classification counts only from a conversation other than the root and the project's | yes: the route stamps the conversation from the place binding, and the fold ignores any other | no |
| A `technical` classification is correct | no | yes: the classifier's judgment, then the named review, the notice and the owner's restore |

**The supported route.** `POST /chief-of-staff/projects/:key/items/:itemId/classify` takes { classification: `technical` | `personal` | `ambiguous`, reason }. Only a session whose own conversation ("The caller's conversation", above) is other than the Chief of Staff root and the project's own may call it. It writes an `item-classification` record under the project, its binding and the item's checkRef. The rules:
- A `technical` classification, and an agreeing review, must name the checkRef the reviewer read; otherwise 409 `item-changed`, so an edit between reading and submitting is never cleared. A `personal` or `ambiguous` one needs no checkRef, because it only blocks.
- A block follows the checkRef across every binding: a rebind that keeps the item never clears it. A `technical` classification counts only on the binding it was made on.
- Classification, review and designation are written only on the lease holder, under one per-project lock, so a designation is never accepted while a block for that project is being written.
- A changed item text (a new checkRef) starts unclassified. After merge, as separate logged actions with no owner tap, a non-author review records the four existing personal-decision items (137342, 128732, 134088, 136110) as `personal`. They are blocked by the server from then on. Until then they are unclassified, which also blocks them. No project or conversation id is hard-coded in the product.

### 2.2 Records (immutable `binding-lifecycle` events, folded by HLC)

All of them carry the current `bindingHlc` and the item's `checkRef = doneItemCheckRef(goal, item.id, item.text)` from `ChiefOfStaffStore.ts`.

- `item-classification` { itemId, checkRef, classification: `technical` | `personal` | `ambiguous`, reason, reviewerConversation (server-stamped), session, by: `review-session` }.
- `measure-review` { itemId, checkRef, conditionHash, restoreKey, verdict: `agree` | `dissent`, note, reviewerConversation (server-stamped from the place binding), session, by: `review-session` }.
- `item-measured` { itemId, checkRef, condition, why, firstReportBy and expectedBy (ISO dates), reviewKey, restoreKey, by: `chief-of-staff-session`, session }. Its record key, in the existing `lifecycle:` key format, is the **assignment id**. Text fields ≤ 2000 (the store's `OWNER_PAUSE_FIELD_MAX`).
- `move-notice` { itemId, checkRef, assignmentId, messageRef, delivered: boolean, by: `chief-of-staff` }: written before the send (`delivered: false`) and again when the delivery receipt for that exact message arrives (`delivered: true`).
- `item-owner-decision` { itemId, checkRef, by: `owner-tap` }: the restore.
- `agent-item-report` { itemId, checkRef, assignmentId, generation, itemState: `not-met` | `met`, nextCheckBy (required on `not-met`), evidence (1..2000, non-blank; longer evidence is linked), session, by: `project-session` }
- `measure-requested` { itemId, requestKey, delivered, by: `chief-of-staff` }: the remeasure request to the project session (§2.5).

**Generation** is the record key (HLC) of the newest owner `reopened` event on the current binding, or `none`, as the caller read it from the project detail (`reopenKey`). A key, not a count, so two machines that saw different reopens never agree by accident. A report with a stale generation gets 409 `stale-report`.

### 2.3 Moved only after the owner was told

An item is **moved** (it leaves the owner's Needs You view) only when all of these hold:

1. It is a `judgment` item of the current binding, its current checkRef matches, it carries no owner `personal` mark, and its classification is `technical` (at least one technical record from a distinct conversation, and no personal or ambiguous record).
2. Its newest `item-measured` record is newer than every `item-owner-decision` on that checkRef.
3. There is a `move-notice` with `delivered: true` for **that exact assignment id**.

**Check A: the review is a real, matching agreement.** The designation cites `reviewKey`, the record key of a `measure-review` record. At designation time the route refuses it (409 `review-not-found` / `review-mismatch` / `review-spent`) unless every one of these holds:
- the record exists on the current binding;
- its server-stamped `reviewerConversation` is neither the Chief of Staff root nor the project's conversation;
- its `verdict` is `agree` (a `dissent` record fails);
- its `itemId`, `checkRef`, `conditionHash` (`sha256(condition)`) and `restoreKey` equal the designation's;
- no other designation already cites that `reviewKey`.

A reviewer name alone, a missing record, a dissent, any field mismatch (another project, binding, item, checkRef, condition or restore key) and reused evidence all fail. The review is a structured record, never free text, so a refusal cannot be read as an agreement by quoting one.

A review is spent once. Designations are written only on the lease holder, under a per-conversation lock that covers the reuse check and the append. A retry is a request whose whole normalized designation payload equals the stored one: item, checkRef, condition, why, firstReportBy, expectedBy, reviewKey, restoreKey and session. It returns the original assignment id and writes nothing. Omitted dates in a retry are resolved against the stored designation's time, not the retry's, so an identical retry still matches. A request citing the same reviewKey with any other field changed gets 409 `review-spent`. The fold enforces the same rule. The candidate is always the newest designation. If that designation cites a `reviewKey` an earlier designation already cites, it is void, and the item goes back to the owner (state 2). The older designation does not revive. This order fails toward visible.

**A designation must follow the restore it saw.** Each designation carries `restoreKey`, the key of the newest owner restore for that item that the Chief read before designating (or `none`), and the review line names the same key. The fold voids a designation whose `restoreKey` is not the item's current newest restore key. So a request that was already in flight when the owner restored, and commits later with a newer HLC, never moves the item: it saw the old restore key.

**Only the place-bound routes write these records, and the fold never trusts a record it cannot re-check.** Only the designation route builds `item-measured` records, only the review route builds `measure-review` records, and only the Chief loop builds `move-notice` records. A structural test fails the build if any other module calls their builders. Beyond that, The fold is pure, but the loop passes it a verifier that re-reads the source records on every tick. The verifier re-runs check A on the designation's reviewKey and re-reads the delivery receipt behind `delivered: true`: the message id, recipient, status and restore action of check B. A designation or a `move-notice` that is forced into the store without a matching review record or receipt therefore never moves the item, even with no send loop running. An unresolvable source (message store unreadable, receipt gone) means not moved: the item stays visible.

**The restore action is stable per designation.** The restore action's token is derived from the assignment id, and every send and retry of that designation's notice carries the same token. It stays valid for as long as the designation could hide the item. A retry that fails can never invalidate the action in a notice that was already delivered.

**What the link does.** The link opens a small page. Opening it (GET) never writes anything, because link previews fetch links on their own. When the link belongs to the item's newest designation and nothing was restored since, the page's own script sends the restore (POST) as it loads, so it is one tap for the owner. On any other valid link the page shows a button and waits. The token is an HMAC of the conversation and assignment id under the agent's own auth token, which every machine of the agent holds. The path therefore skips the bearer sign-in, and a wrong token gets 403. When the agent has no public address or no auth token, no restore link can be built, so no item can move.

**A restore works on any machine.** Every other measured record is written only by the lease holder. A restore only makes an item visible again and wins in any order, so whichever machine serves the tap records it. If that machine also runs the checks, the project is recomputed before the tap returns. Otherwise the answer says it is recorded and not rechecked yet (`checked: false`), and the lease holder recomputes it on its next tick.

A name alone, a missing message, a dissent, a field mismatch (another project, binding, item, checkRef or condition) and a reused message all fail. The fold trusts only what the route accepted, so a record forced into the store without passing check A is shown as `owner-decision`: the loop re-runs check A before it sends any notice.

**Check B: `delivered: true` is a real receipt.** Only the Chief loop writes `move-notice`. It writes `delivered: true` only when the messaging layer's delivery receipt satisfies all of these:
- the receipt is for the exact message id the loop sent for that assignment, and it is the agent's own outbound send. The receipt carries its message id and direction, and the match compares both, so another message with identical text and link, or an inbound copy of the notice, never satisfies it. On Telegram the source is the root topic's outbound log row for that id. That row is written only after Telegram accepts the send and returns the id;
- it was delivered to the owner's conversation (the Chief of Staff root topic), not to another recipient;
- its status is delivered, not queued, pending or retrying;
- the sent text says something in words and carries the complete, stable restore link for that exact item and assignment. The link identifies the item, so one plain message may tell the owner about several items, each by its own link. A part of a link, a longer one or another one does not count. The link is written plainly with a space in front, or as a named link `[name](link)`; brackets, quotes and closing punctuation may touch it. The words are not compared: the notice names each item and why it moved in plain language, and its author answers for that;
- the restore action resolves: the loop calls the restore route's check-only form with the action's token and gets 200 for that item and assignment.

On any miss it writes `delivered: false` with the reason, and the item stays visible (state 2).

**The receipt is read durably, not from a recent window.** The receipt is looked up by its exact message id in the whole message log, read back only to the earlier of the designation's time and the original send record's time (never the confirmation record's time, so a late confirmation still finds it after a restart), so newer messages in the topic never push it out. A match is remembered for the life of the process, because Telegram does not un-accept a message. It is bound to the exact restore action that was delivered: after a link or secret change, the receipt is read again and must carry the current action. The delivered text does not, so the item shows again, without a re-send. A restarted process or a new lease holder reads the log again. When the receipt cannot be read (a log rotated away, or a lease holder whose log lacks it), the item shows to the owner again (state 2). The notice is still never re-sent: a designation with a `delivered: true` record (`noticeConfirmed`) is not in `noticesPending`. When the receipt reads again, the item moves again with no new notice. "Delivered" means Telegram accepted the message. It never means the owner read it, and no surface says so.

Until the delivered notice exists, the item stays the owner's (state 2), even though it is designated. So a failed or unconfirmed delivery leaves it with the owner, and the notice can be retried. A notice confirmed for an older assignment never counts for a newer one (a stale approval). **A restore always wins, in any arrival order.** A restore voids every designation older than it. A delivery receipt or a retried notice that arrives later for the same designation never revives it, because the move is judged against the designation's own record, which is older than the restore. After a restore, the Chief does not resend that designation's notice; only a new designation, with its own review and its own delivered notice, can move the item again. Two concurrent designations resolve to the newest; each needs its own delivered notice.

A report on an item that is not moved gets 409 `item-not-technical`. That covers deterministic items, unknown ids, every item of the four personal-decision projects, and any item still waiting for its notice.

**Only the newest counts, and superseded never revives.** Per item, only the newest `item-measured` record is the candidate designation. If it is void (restored, stale binding or checkRef, or its notice is undelivered), the item is the owner's: the fold never falls back to an older designation. This holds at write time and in the fold.

A report counts only if its `assignmentId` is the current designation and its `generation` is the current generation. Otherwise it gets 409 `stale-report`, and the fold ignores it whatever its write clock says.

**A restore survives reopen.** `item-owner-decision` is not dropped by a later `reopened`.

### 2.4 Exclusive item states

Each judgment item of a bound project is in exactly one state, whether or not deterministic items pass (failing deterministic items keep the existing not-done verdict; the item states still drive the page and the check requests). They are evaluated in this order, and the first that applies wins:

| # | State | Condition | Held by |
|---|---|---|---|
| 1 | **Owner checked** | The owner's existing item-check is on it, whether or not it is assigned (an owner check outranks any assignment) | Done for that item; still part of the final sign-off |
| 2 | **Owner decision** | Not owner-checked and not moved (no live designation with a delivered notice) | The owner |
| 3 | **Evidence of completion** | Assigned; the newest counting report is `met` | Pending the owner's final sign-off |
| 4 | **Measuring** | Assigned; the newest counting report is `not-met` and inside its deadline, or there is no report yet and the first-report deadline has not passed | The project session |
| 5 | **Overdue** | Assigned; its deadline has passed (the first report not made, or the newest `not-met` has lapsed) | The project session, asked to remeasure. The loop sends it one remeasure request per deadline, with bounded retries (§2.5); never the owner. |

**Restore on a checked item.** The restore is recorded and voids every older designation, but it never removes or alters the owner's check: the item stays in state 1. Unchecking stays the owner's existing tap.

**Deadlines.** The Chief sets `firstReportBy` and `expectedBy` at assignment from what the condition needs; `firstReportBy` must be no later than `expectedBy` (409 otherwise). If the Chief gives neither, `firstReportBy` is 24 h and `expectedBy` 7 days after the assignment. Each `not-met` report carries its own `nextCheckBy`; one later than `expectedBy` is stored, but the item counts as overdue from `expectedBy` on. Past the current deadline the item is overdue (§2.5: a check request to the project session, listed in the Chief's daily summary). A late report is still accepted and counted: a late `met` moves the item to state 3, and a late `not-met` sets a new deadline, but if that deadline is past `expectedBy` the item stays overdue. Every report renews only its own deadline.

**Nothing is measured without end.** Once an assignment passes its `expectedBy` (chosen by the Chief at assignment, as a judgment of how long the condition takes to observe), an item still unresolved at that date (not in state 3) gets one line in the owner's existing daily note, once, on the day it passes: "Agents are still measuring <item> on <project>, since <date>." It is not repeated; the project page keeps showing it. It is visibility, not a new ask; the restore is one tap from the project page and from the notice. The Chief may re-designate with a new `expectedBy` (a new review and a new delivered notice), which shows in the same line.

### 2.5 Project verdict and the owner's card

**Where measured behaviour begins.** It applies only to a project that has at least one item in state 3, 4 or 5, which means at least one live assignment. Every other project uses the existing path unchanged: today's verdict, `waitKindOf` (`ChiefOfStaffWaitCards.ts:309`) and `composeWaitCard`, byte for byte. That includes:
- an untouched project, such as each of the four personal-decision projects;
- a project with a designation whose notice is not yet delivered;
- a project whose last designation was voided by a restore or a stale binding.

So a confirm wait stays a confirm wait until an agent actually holds an item, and the last restore returns the project to the existing path in the same request.

For a project with at least one live assignment, the verdict comes from the items' **current** states (never their history), checked in this order; the first that applies wins:

1. **Any item in state 2** (an unassigned, unchecked judgment item): the verdict is `waiting-on-user`, wait kind `answer` (not `confirm`). The card names only the state-2 items: title "<project> needs your decision", ask "Decide: <item text>" (the first, with the count of others). The brief lists the state 4–5 items as "being measured by agents". It never says "looks done" while any item is in state 4 or 5.
2. **Otherwise, any item in state 4 or 5**: the verdict is `moving` (`floored: 'agents-measuring'`). No Needs You row; any wait card clears through its normal sync. This includes the case where the owner has just checked the last personal item.
3. **Otherwise, any item in state 1** (owner-checked) **while deterministic checks pass**: the verdict is `waiting-on-user` with wait kind `confirm`: "<project> looks done and needs your OK", with the evidence shown beside each state-3 item. Closing needs the owner's explicit word, as today. Confirm-done covers the state-3 items in the same tap, and only those: the tap signs the exact set of report ids it showed, with the binding version. Immediately before closing, the lease holder re-reads and re-checks the current binding and checkRefs, that each state-3 item still has exactly the signed `met` report as its newest counting report, and that there was no restore, reopen or re-designation since. It refuses (409 `item-changed`) on any change, any item in state 4 or 5, or any unchecked personal item (`not-all-checked`). The freshness check runs before anything is written: today's close path writes the `owner-confirmed` check before its last re-check (`ChiefOfStaffLoop.ts`, the verified close), so this change moves the item-state re-check ahead of that write. A refused tap leaves neither an `owner-confirmed` check nor a closure. The tap carries the picture it showed as a short digest of the item-state fingerprint (below), which covers every report key, designation, restore and reopen: `--<12 hex>` after the binding version that Finish signs, and `~<6 hex>` on the Confirm-done button, whose id has a 64-byte limit. The digest is a freshness check, not a secret, and it is present only while an item is moved. The owner-needs completion transaction carries no such picture, so it refuses while any item is moved; Finish and Confirm-done stay available. The same checks apply on every close path: Finish, Confirm-done, a proxied tap, and the owner-needs completion transaction (`appendOwnerNeedsDecision`), which closes bindings on its own.
4. **Otherwise every judgment item is in state 3, and deterministic checks pass: complete by measurement.** The verdict is `moving` with `floored: 'complete-by-measurement'`. Nothing asks the owner: no wait card, no Needs You row in either schema, no daily-note line, no board card, no closure, no completed-initiative mirror and no owner-confirmed record. The Projects page shows "Complete by measurement · Open", with the evidence one tap away and the owner's existing Finish as an optional close. A `met` report has no expiry; it stops counting only when a newer `not-met` arrives, the item is restored or re-designated, the project is reopened, or the binding or checkRef changes. Any of these, or a failing deterministic check, returns the project to the matching state above in the same tick.

**No carry-forward across item changes.** The loop's evidence hash (which lets an unchanged project keep its last verdict, `ChiefOfStaffLoop.ts` carry-forward) includes an item-state fingerprint: each item's state, current designation key, its notice delivery state, newest counting report key, every restore key and the reopen key. Any restore, re-designation, notice delivery, report or rollback therefore changes the hash, and the verdict is recomputed; a measured verdict can never outlive the last assignment. A lease holder on a build without this change does not carry a measured verdict, because it never wrote one.

While deterministic checks fail, the existing not-done verdict stands, and the item states still drive the page and the check requests.

**Overdue measurements go back to the project session, never to the owner.** An overdue item never creates an owner row by itself; a state-2 item on the same project still gets its decision card (rule 1 wins). Momentum is unchanged: where Momentum owns a project's wait (`ChiefOfStaffWaitCards.ts`), a "needs your decision" card for state-2 items is never suppressed by Momentum's ownership of the wait (it is shown as its own card, exactly once), and the loop's Confirm-done offer reads the item states, so it is offered only under rule 3. An item in state 5 keeps the verdict `moving` (`floored: 'agents-measuring'`, never `stalled`, so the restart and "stalled but paused" owner paths never fire). Once per deadline, the loop delivers a remeasure request to the project's own session through the existing agent-message route (`POST /messages/send` to that conversation's session), naming the item, its condition and the missed deadline. Before sending it writes a `measure-requested` lifecycle event keyed by assignment id, generation and deadline, so another tick or another machine does not start a second request, and a reopen (new generation) always gets a fresh request. If delivery is not confirmed, the loop sends it again under the same key, at most five times for one deadline, counted from the records the holder can see: at once, then after gaps of 15 minutes, 30 minutes, 1 hour and 2 hours. These are bounded retries: delivery is not guaranteed, and a retry may duplicate a request that already arrived, which is harmless because a remeasure request is idempotent. After the fifth attempt the item stays listed as overdue, and past `expectedBy` it gets its one daily-note line. A project with no running session on the lease holder uses up no attempt and is asked when one runs. While the message router still holds a sent request for a busy session, the loop follows that message instead of sending a copy; the message's thread id is made from the request key and kept on disk, so this survives a restart on the same machine.

Each attempt is recorded before it is sent. After every wait the loop reads the lease, its epoch, the item and the recorded attempts again in the same step that writes the attempt, and the lease once more before sending; an attempt whose lease was lost in between stays spent and is not sent. A machine that has just taken the lease sends no remeasure request for 15 minutes, so the previous holder's attempts can replicate to it. Remaining limit: if the two machines cannot exchange records for longer than that, the new holder counts only the attempts it can see, so extra attempts are possible. There is no fixed maximum across several machines cut off from each other. That is accepted: a duplicate request closes nothing and never reaches the owner. The existing `check-requested` (which only schedules a Chief check) is not used for this. Past `expectedBy`, an unresolved item is named once in the owner's daily note (§2.4) and stays on the Chief's daily summary until it is resolved, restored or re-designated. The Chief's daily summary lists overdue items for the Chief only.

**The Projects page and Finish read the item states.** `rowExtras` in `workProjectsRoutes.ts` counts as "needs your check" only the items in state 2, plus unchecked personal items. Items in states 3–5 are listed as "being measured" or "measured: <evidence>". `finishWhy` and the `not-all-checked` gate exclude items in state 3 and refuse on states 4–5 with "still being measured".

**Where the owner sees it.** Every personal ask ("needs your decision") and every final sign-off on a project holding a personal judgment ("looks done and needs your OK") must reach the owner exactly once on Needs You, in schema 1 and in schema 2, with the owner-admission filter on and with it off. This holds on the combined build with the repaired adapter (Needs You never hides a card that waits on the person). An old adapter that hid `confirm` waits when its filter was enabled is not a behaviour this change relies on. Evidence text passes through the existing `inertText` before display.

`waitKindOf` and `composeWaitCard` get the item states as an optional input, and the existing call path passes none. For any project without a live assignment their output is byte-identical to today's.

### 2.6 Evidence of completion vs. final sign-off

`met` is evidence that the measured condition holds (the symbol), not the state itself. It does not certify the item, write an owner item-check, edit the done list or close the project. On a project holding a personal judgment, the corroboration is the owner's Confirm-done with the evidence in front of them. A project complete by measurement is shown as such and never closed by an agent; the owner may close it with one tap or leave it. An item with no report stays in state 4 or 5, never 3. Only the owner's taps close a project, as today.

**What the safeguards are.** The named review is a record of who looked, not proof of independence: Echo's sessions share one OS user and one agent key, so the server cannot prove which mind designated or reviewed (Chief 8575a5d5's installed independence proof is not met, and the Chief withdrew that requirement in 5f5c8f99). The safeguard is the owner's own view: no item leaves Needs You until the Chief's one-line notice naming that item, why it moved and a one-tap restore is confirmed delivered in the owner's conversation; the item stays on the Projects page with its restore button; nothing closes it; and one tap returns it.

**Remaining loss paths.** (1) The notice is delivered but the owner never reads it: the item is off Needs You, still on the Projects page and in the owner's conversation. (2) The Chief's "why" is wrong or misleading: the named review is the only check before the notice, and the owner's restore after it. (3) A delivery receipt that reports success for a message the owner's device never showed (a channel-level false positive) moves the item; the line stays in the conversation history and on the Projects page. (4) On a mixed project the moved item leaves Needs You while the project's row remains for its personal items; the row's brief lists the moved item as "being measured by agents", so it is still named.

### 2.7 Reachable without a Needs You row

The project detail (`projectsOverview` and the console Projects page, `dashboard/console/projects.js`, in this repo and built in this change; the apps embed the console pages, so no separate app code is needed) lists every designated item, delivered or not. For each it shows the condition, the state, the deadline, the newest report and its evidence, who designated it, the named review and the notice's delivery, and a **"This is my decision"** restore button, which opens the notice's own restore link. It shows even when the project has no Needs You row. A restore acts in the same request. The restore route (also reached from the notice's one-tap link) writes the restore and then calls the loop's check for that project directly (unpark only emits an event; this route runs the check), so the project is recomputed under §§2.4–2.5 before the tap returns. An owner-checked item stays in state 1. An unchecked item returns to state 2. If that was the project's last live assignment, the project uses the existing path (§2.5 "Where measured behaviour begins").

### 2.8 The two current projects

After merge, the Chief designates item b of 61449 and of 9210 (each its project's only judgment item, classified technical by the Chief), each with a distinct reviewer's recorded agreement, and sends the owner one notice line per item:

- 61449 b: "7 consecutive days with no machine showing a leftover-session pile-up (now 0 of 7)".
- 9210 b: "A recorded Scout retest in which every message lands in its right topic". The first report is `not-met`, evidence "No verified record of the Scout retest was found."

Neither project is closed, and nothing is sent to Scout.

## 3. Tests (unit + route + card, plus the e2e "alive" test for 503 → 200)

1. **Protected by default, on the real unmarked shapes.** The fixtures are sanitized copies of the four personal-decision projects as stored today: deterministic item `a` passing, plus unmarked judgment item `b` with certify `owner-confirms`.
   - **Control and challenged worlds.** A control world and a challenged world hold the same four projects. In the challenged world each item `b` gets a recorded `personal` classification from a distinct conversation, then a conflicting `technical` classification from another distinct conversation, then an agreeing review and a designation.
   - **Refusal.** Each designation is refused (409 `personal-judgment`), nothing is written, and the detail shows `b` blocked, in state 2.
   - **Same view after a tick.** After a check tick, both worlds must match exactly on every surface the owner sees:
     - the recorded verdicts (`waiting-on-user`, a confirm);
     - the note with its Confirm done action;
     - the project rows of `GET /chief-of-staff` (`waitKind: confirm`);
     - the Needs You rows built from them (schema 1);
     - the wait-card sync input that feeds the owner card (schema 2).
   - **An unseen item.** A previously unseen unmarked item of the same shape is refused (409 `not-classified-technical`); with a missing review the designation is refused; after an `ambiguous` (inconclusive) classification it is refused as `personal-judgment`. Its confirm survives unchanged.
   - **Other refusals.** A classification written from the project's own conversation or the root is refused (403), at the route as well. The route stamps the reviewer conversation from the place binding and ignores any body field. Designation is refused (403) to any session but the Chief's root. A wrong restore token is refused (403).
   - **Edits and rebinds.** An older build's stripped classification puts the project on the existing path with its confirm unchanged. An owner `personal` mark blocks whatever is recorded. A classification on an old checkRef does not carry over to edited text. A technical classification or agreeing review naming an old checkRef is refused (`item-changed`). A `personal` block survives a rebind that keeps the item, against a new technical classification. A technical classification from the old binding does not count after a rebind.
   - **Lease.** A non-holder cannot write a classification.
2. **Default visible.** With no designation, every project's verdict and card are byte-identical to the current build's, including a designated project whose notice is not yet delivered and a project right after its last restore.
3. **Separation.** A designation from a project session or any non-Chief session gets 403. A designation naming the Chief's own session, or the project's session, as its reviewer is refused (409 `review-not-distinct`); one without documented technical evidence or a review is 400. A report from the Chief, a wrong session or another project's session gets 403.
4. **Exclusive states.** Every state in §2.4 is reached and none overlap. The first-report deadline passing → overdue. A lapse → overdue, not measuring. A `not-met` without `nextCheckBy` → 400. An overdue item keeps `moving`, sends one remeasure request per deadline (retries: §2.5) and never makes an owner row; a stale Confirm-done (a newer report since load) gets 409 `item-changed`.
5. **Freshness.** These reports are refused and ignored by the fold: one with an old `assignmentId` after a re-designation; one with an old `generation` (reopen key) after a reopen with the binding and checkRef unchanged; one written after a restore with the pre-restore `assignmentId`, even though its write clock is newer. Blank evidence → 400.
6. **Restore.** On a moved, unchecked item it restores state 2 in the same request. If it was the project's last designation, the project returns to the existing path (test 2's byte-identity). The restore survives a reopen. Reports from before the restore never count after a re-designation. A restore on an owner-checked item leaves the check in place (state 1).
7. **Mixed project, real card and both clients (filter on and off).** One moved item plus one personal item: the item leaves Needs You but the project row remains, saying "needs your decision" for the personal item only and listing the moved item as "being measured by agents"; in schema 1 and schema 2 the row shows once, never "looks done". After the owner checks the personal item → `moving`, no row. After `met` on the technical item → "looks done and needs your OK" with evidence. Final close only by the owner's checks plus Confirm-done.
8. **Stale and alternate close.** Confirm-done is refused when the signed `met` report was superseded, an item was restored, the project reopened, an item is measuring or overdue, or a personal item is unchecked; Finish and a proxied tap get the same refusals.
9. **Late evidence.** A `met` after the deadline moves the item to state 3; a `not-met` whose `nextCheckBy` is past `expectedBy` is stored but the item stays overdue; `firstReportBy` after `expectedBy` → 400.
10. **Measured-only project.** Before the first report it is `moving` with no row; after `met` on every item it is complete by measurement (test 16), never a confirm card.
11. **Stale binding.** An old `bindingHlc`, or a checkRef after an owner text edit → 409, ignored.
12. **Mixed fleet.** Against the current main build, the new events are unknown lifecycle events, counted and surfaced by name, and the project asks the owner as before (it fails toward visible).
13. **Old-shape report.** An `agent-item-report` without `assignmentId` and `generation` is refused at write and ignored by the fold.
14. **Notice gates the move.** A designation without a `move-notice` delivered for that exact assignment leaves the item in state 2 (on Needs You). A failed delivery (`delivered: false` only) leaves it there and is retried. A notice delivered for an older designation never moves a newer one (stale approval). A restore written before a delayed delivery receipt or a retried send for the same designation still wins, in every arrival order. Two concurrent designations resolve to the newest, which needs its own delivered notice. The notice text names the item, why it moved, and a restore link that works (the link's tap writes the restore).
15. **Expected-by visibility.** Past `expectedBy`, only items not in state 3 get the one daily-note line, once, and no Needs You row appears; a Confirm-done with state-3 items and every personal item checked closes the project in one tap.
16. **Complete by measurement.** A project whose every judgment item is moved with current `met` evidence and whose deterministic checks pass is `moving` / `complete-by-measurement`: no ask from the loop, no board card, no Needs You row in schema 1 or 2 (filter on and off), no daily-note line, no closure, no completed-initiative mirror and no owner-confirmed record. The Projects page shows "Complete by measurement · Open" and the evidence. A newer `not-met`, a restore, a re-designation, a reopen, a stale binding or a failing deterministic check returns it to work in the same tick; the owner's optional Finish closes it. Unmoved → moved → `met` ends complete by measurement; an owner-checked item beside state-3 items gets the confirm card.
17. **Overdue goes to the project session.** A state-5 item keeps `moving`, sends one remeasure request to the project session per deadline and generation (retries: §2.5; not `check-requested`), and never reaches the restart or "stalled but paused" owner paths.
18. **No carry-forward and no revival.** With unchanged deterministic evidence, a restore, a re-designation, a notice delivery, rollback or lease transfer recomputes the verdict; an older designation never revives when the newest is void.
19. **Close writes nothing on refusal.** A stale Confirm-done, Finish, proxied tap or owner-needs completion leaves no `owner-confirmed` check and no closure.
20. **Remeasure delivery.** One message to the project session per deadline, keyed by `measure-requested`. An unconfirmed delivery is retried under the same key at the recorded gaps, with no guarantee of delivery: five attempts per deadline, based on the records the holder can see. No running session uses up no attempt. A new lease holder waits 15 minutes first; if replication is delayed beyond that, extra attempts are possible. A reopen gets a fresh request. A mixed project with an overdue item and a state-2 item, with Momentum owning the wait, shows the decision card once. A project with a stripped measured record stays on the existing path.
21. **Projects page and Finish.** `rowExtras` lists state-2 items and unchecked personal items as needing the owner, and states 3–5 as measured or being measured; Finish is not blocked by state-3 items and is refused while any item is in state 4 or 5.

22. **Review evidence (check A).** A designation is refused when: it has no reviewKey; the review record does not exist; the review was written from the root or the project's conversation; a review route call whose token is not place-bound to a conversation is refused (403); the verdict is `dissent`; any field differs (another project, binding, item, checkRef, condition hash or restore key); or the reviewKey is already cited by another designation. A `/messages/send` message naming the reviewer is never accepted as a review. Two concurrent designations citing one reviewKey: one write succeeds, and a retry with an identical payload returns the original assignment id; a resubmission with a changed `expectedBy` or `why` gets 409 `review-spent`; a retry that omits both dates, sent after the clock has moved on, returns the original assignment id with no second write. If a later designation citing a spent reviewKey reaches the store anyway, the item is in state 2 and the earlier designation does not revive. A structural test fails if any module other than the three named routes calls the builders. A designation whose `restoreKey` is older than the item's newest restore (a request in flight across a restore) never moves the item. A record forced into the store without passing check A never moves the item, and no notice is sent for it. A genuine review with a forced designation that the Chief never made, with the send loop running, is caught by the structural builder test (no module but the designation route can write it). This is the stated residual limit: the store does not sign individual records. With no send loop running, a forced invalid designation paired with a forced `move-notice` with `delivered: true`, and a valid designation paired with a forced delivery record that has no receipt, both leave the item in state 2 (the fold's verifier).
23. **Delivery receipt (check B).** The item stays in state 2 when the receipt is for another message id (including another outbound message with identical text and restore link), is an inbound copy of the notice, was delivered to a conversation other than the owner's, is only queued, pending or retrying, or when the sent notice has no words beside its links, lacks the complete restore link, carries only a part of it, a longer one or one for another item or assignment, or its restore action's check-only call fails. Only a delivered receipt for the exact notice with a working restore writes `delivered: true`. A restore from the notice's action before the receipt arrives and after it both leave the item in state 2, including on a mixed project whose row remains. When notice M1 is delivered and a retry already in flight fails afterwards, tapping M1's restore action still works. The notice row is found by its exact id behind 3,000 newer topic messages (the old 200-message window lost it), and again by a restarted adapter. On a new lease holder, or after a restart with the receipt unreadable, the item shows again, `noticesPending` stays empty (no re-send), and it moves again once the receipt reads. A confirmation written 30 minutes after the send still finds the row after a restart. A changed restore secret or link host in the same process shows the item again, without a re-send.

**Live proof after merge** (Live-User-Channel Proof): on a throwaway agent, drive one mixed project through the console: the Chief designates with a recorded review, the notice reaches the owner's conversation with a working restore, the project reports `met`, the owner sees the evidence and confirms; plus one restore from the notice and one failed delivery that keeps the item on Needs You. The signed scenario matrix is the done gate.

**Outcome measure.** The Chief's daily summary counts, per day: projects in `agents-measuring`, owner restores, items past `expectedBy`, notices awaiting delivery, and Confirm-done taps over measured items. These are counts, not causes; the Chief reads each restore to judge whether its designation was wrong.

## 4. Not in scope

No change to `certify: agent-may-certify` and no new judge. No rebind, no message to Scout, no setting flip or restart. The designations, reviews and notices for 61449 and 9210 are separate logged actions after merge.

## 5. Rollback

Revert the change. The reverted build ignores the new lifecycle events, so both projects return to today's owner ask. Stored data needs no repair.

## Maturation plan

- **test-agent-live:** the live user-channel proof on a throwaway agent with a Chief of Staff and one mixed and one measured-only bound project: the Chief designates with a recorded non-author review, the notice with a working restore reaches the owner's conversation, the project session reports `not-met` then `met`; the mixed project keeps its row for the personal item and later shows one confirm with evidence; the measured-only project shows "Complete by measurement · Open" with no ask; plus one restore from the notice and one failed delivery. Signed scenario matrix is the done gate.
- **dev-agent-live:** live on the development agent (Echo) from the release that carries it. First use: the Chief designates 61449 b and 9210 b, each with a recorded review and a delivered notice to the owner, as separate logged actions.
- **fleet:** follows `chiefOfStaff.enabled` (development-agent gated today); with no designation, every project behaves exactly as today, so no separate gate.
- **graduation criterion:** on Echo, within 14 days of the first delivered notice, at least one moved item reported `met` or `not-met` with evidence, zero owner-found cases of a personal ask missing from Needs You, zero items moved without a delivered notice, and no false "looks done" ask on a moved project. A zero count of reports is not a pass.
- **dark-window:** none. If the criterion is not met within 14 days of the first delivered notice, the reason and a new date are recorded on the Chief of Staff project entry.
- **ladder:** not applicable: it rides the Chief of Staff gate (chiefOfStaff.enabled)

## Multi-machine posture

- The four new lifecycle events — unified: they are `binding-lifecycle` records in the Chief of Staff store, which already replicates through the existing union read (the same path as owner item-checks and pauses), so every machine folds the same item states.
- The item-state fold and verdict — unified: computed from the replicated records on read; there is no machine-local cache.
- The move notice — sent once by the lease holder's Chief session; `move-notice` records replicate, so another machine never sends the same notice and every machine folds the same delivery state.
- Owner taps (restore, Confirm-done) — proxied to the lease holder by the existing project tap routes.
- Wait cards — written only by the lease holder's loop, as today.
- Mixed builds — an older lease holder reads the new events as unknown lifecycle events and asks the owner as before: it fails toward visible and never hides a decision, until that machine updates. An older build keeps only minimal fields of unknown records in its own copy; a new build reads each record from its writer's full journal entry, and if any record for an item is available only in stripped form, the whole item is treated as state 2 (the owner's decision) until the full record is read, so a stripped newer restore or `not-met` can never leave an older assignment or `met` in effect.

## Decision points touched

| Decision point | Classification | Basis |
|---|---|---|
| Who may designate, report, restore | invariant; basis: enumerable-domain; evidence: three roles, each bound to one place-bound session or the owner tap (§2.1) | Authority must not be a judgment call: a project session deciding its own eligibility is the defect being fixed |
| Whether an item is personal or technical | judgment-candidate | Floor: a personal or ambiguous item never moves; the item moves only with documented technical evidence, a distinct reviewer's recorded agreement and a delivered notice with a working restore. Arbiter: the Chief, then the owner's restore. |
| Whether an item has left the owner's view | invariant; basis: enumerable-domain; evidence: a delivered `move-notice` for the exact assignment, and no newer restore (§2.3) | |
| Whether a report counts (assignment id, generation, binding, checkRef) | invariant; basis: enumerable-domain; evidence: freshness is equality on four recorded ids (§2.3) | Pure identity comparison |
| Item state (§2.4) | invariant; basis: enumerable-domain; evidence: five exclusive states, first-match order | A fold over records, no competing signals |
| Whether a measured condition actually holds | judgment-candidate | Floor: `met` never certifies or closes; the owner's existing checks and Confirm-done close. Arbiter: the owner, shown the evidence. |
| How long a measurement may run (`expectedBy`, `nextCheckBy`) | judgment-candidate | Floor: every assignment has a finite `firstReportBy` and `expectedBy`, and past `expectedBy` the owner sees one line once. Arbiter: the assigning Chief session chooses both from what the condition needs. Fallback: 24 h first report and 7-day `expectedBy` when the Chief gives none; `nextCheckBy` is required on every `not-met` (no fallback). |
| Field lengths | invariant; basis: external-constraint; evidence: the Chief of Staff store's validator caps lifecycle fields with `OWNER_PAUSE_FIELD_MAX` (2000; owner quotes use `OWNER_PAUSE_QUOTE_MAX`, 4096), and these records reuse the 2000 field limit; fuller evidence is linked, not inlined | |

## Frontloaded Decisions

1. No agent certifies a judgment item; agents only measure, and `met` is evidence (Jobs and Projects 0f804df0).
2. With no delivered designation, today's behaviour is the default. No reviewer appointment exists (Chief 5f5c8f99).
3. Projects without a live assignment take the existing path byte for byte.
4. The designations for 61449 and 9210 are separate logged actions after merge, never part of this change; only the Chief messages the owner about them.
5. Owner tap routes use the existing owner signing (Face ID in the app), like Confirm-done; no new signing kind.
6. Confirm-done covers measured items with evidence in one tap; personal items keep their own checks.

## Open questions

*(none)*

## Related work

```related-work-json
{
  "observedAt": "2026-12-22T01:24:00Z",
  "paths": [
    "src/core/ChiefOfStaffLoop.ts",
    "src/core/ChiefOfStaffStore.ts",
    "src/core/ChiefOfStaffWaitCards.ts",
    "src/server/memorySessionGuard.ts",
    "src/server/routes.ts",
    "src/core/SessionManager.ts",
    "src/server/callerConversation.ts",
    "src/server/middleware.ts"
  ],
  "keywords": [
    "done item",
    "judgment",
    "agent-may-certify",
    "waiting-on-user",
    "binding-lifecycle",
    "looks done",
    "caller's conversation",
    "X-Instar-Session-Id",
    "session binding"
  ],
  "semanticScope": "How a Chief of Staff project whose judged done items are measurable technical work stays with agents, while personal decisions stay visible to the owner and only the owner closes the project. How the server learns which conversation a calling session works in.",
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the Studio agent server returned 35 projects. Chief of Staff owns this code; no other project changes how done items are judged. Read again 2026-12-22T01:20Z for the caller rule: 35 projects.",
      "locator": "evidence:studio-projects-api-2026-12-21T02:35Z",
      "matchCount": 2,
      "matches": [
        {
          "ref": "chief-of-staff",
          "decision": "extend",
          "reason": "The tracker this feeds. It adds lifecycle events, one item-state fold and the wait-card wording; nothing else in the project moves."
        },
        {
          "ref": "identity-security-levels",
          "decision": "set-aside",
          "reason": "Its pieces decide which person, phone or browser may approve. This rule records which of the agent's own sessions acted and grants no approval."
        }
      ]
    },
    "open-specs": {
      "coverage": "partial",
      "evidence": "docs/specs on base a9ac8413 searched by name (chief-of-staff, cos-, work-door) and by content (done item, agent-may-certify, judgment item), then read for how a judged item reaches the owner. Searched again on base 34ed650e for the caller rule, by content (X-Instar-Session-Id, session binding) and by name (identity, session token).",
      "locator": "repo:docs/specs",
      "matchCount": 6,
      "matches": [
        {
          "ref": "repo:docs/specs/chief-of-staff-topic.md",
          "decision": "extend",
          "reason": "Defines judged items as owner-confirms by default and agent-may-certify as the delegated form. This change adds neither certification nor delegation: agents only measure granted items, and the default stays not done."
        },
        {
          "ref": "repo:docs/specs/work-door-project-rows.md",
          "decision": "reuse",
          "reason": "Its owner per-item checks and Confirm-done stay exactly as they are, and the new records use the same doneItemCheckRef those checks use."
        },
        {
          "ref": "repo:docs/specs/cos-owner-pause-record.md",
          "decision": "reuse",
          "reason": "Follows its pattern: new binding-lifecycle events that older builds store and ignore, so a mixed pool degrades to today's behaviour."
        },
        {
          "ref": "repo:docs/specs/agent-work-cards-default.md",
          "decision": "set-aside",
          "reason": "Covers agent-work cards on the Work Board, a different record; it does not decide when a tracked project is raised to the owner."
        },
        {
          "ref": "repo:docs/specs/integrated-being-ledger-v2.md",
          "decision": "set-aside",
          "reason": "Gives each session a write token for its own ledger. Its switch is off by default and on this agent, so no session holds such a token. The token file is readable by every session of the same OS user, so it would not prove more about which session acted."
        },
        {
          "ref": "repo:docs/specs/needs-you-owner-source-adapters.md",
          "decision": "extend",
          "reason": "Section 6 lets only the project's session write a project question. The same caller rule now answers that check, so both use one resolver."
        }
      ],
      "limit": "Name and content search of tracked specs only; specs that exist only on open branches were covered through the open pull request search."
    },
    "open-prs": {
      "coverage": "partial",
      "evidence": "Changed-file lists of the 200 open pull requests the GitHub CLI returned, searched for ChiefOfStaffLoop, ChiefOfStaffStore, ChiefOfStaffWaitCards, memorySessionGuard and chief-of-staff, then read for whether they change how a judged item or a claims-done verdict reaches the owner. Searched again 2026-12-22 for the caller rule: titles of all 163 open pull requests, and changed files of the newest ones, for middleware.ts, SessionManager.ts and the Chief of Staff files.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 7,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3865",
          "decision": "set-aside",
          "reason": "Records project waits as blocker candidates behind a switch that is off; it does not change the verdict a check reaches."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3869",
          "decision": "set-aside",
          "reason": "Changes which Needs You policy is the fleet default; it reads waits after they are made and does not change when a project waits on the owner."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3976",
          "decision": "set-aside",
          "reason": "Keeps the project purpose in recovery summaries and edits the same awareness entry; a text-level overlap only, resolved at whichever lands second."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4212",
          "decision": "set-aside",
          "reason": "Confined member conversations on Codex agents edit the scoped-token branch of the same middleware. A scoped session keeps its own binding here, so the two rules do not meet."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3411",
          "decision": "set-aside",
          "reason": "Handles a missing or unreadable agent key in the same middleware. This rule marks a request only after the key comparison has passed; whichever lands second resolves the text."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3423",
          "decision": "set-aside",
          "reason": "Gives team members a conversation without tools. It decides what a person may do, not which session called."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4930",
          "decision": "set-aside",
          "reason": "Edits other parts of SessionManager.ts (process patterns); a file-level overlap only."
        }
      ],
      "limit": "The first search covered the 200 pull requests the CLI returned. In the second, about 80 of the 163 were searched by changed file; the older ones by title only, because GitHub refused the larger file query."
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "git log of base a9ac8413 since 2026-12-13 for the changed source paths: one merge touches them. On base 34ed650e since 2026-12-14, middleware.ts, SessionManager.ts, ChiefOfStaffLoop.ts, memorySessionGuard.ts and the caller check have six merges; the two that matter to this design are listed.",
      "locator": "https://github.com/JKHeadley/instar/pull/4767",
      "matchCount": 3,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4767",
          "decision": "reuse",
          "reason": "Project Momentum continuation added chain-link and background-live lifecycle events; this change appends more event names to the same forward-compatible list and leaves continuation untouched."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4911",
          "decision": "extend",
          "reason": "The first release of this design. It accepted a scoped token only; the caller rule extends it to ordinary sessions."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4922",
          "decision": "set-aside",
          "reason": "Protects a session's stored conversation id from helper processes. The caller rule reads the server-issued session id instead."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "The tracker evidence files for the two projects that need this (Agent Management 61449 and Threadline 9210) and Chief b7ef1a81's tracker correction assigning the supported route to this session. For the caller rule: Chief a212266b, which assigned the repair and named the same change for the project question.",
      "locator": "evidence:needs-trial-20261220-tracker-61449-9210",
      "matchCount": 0,
      "matches": []
    }
  }
}
```
