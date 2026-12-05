---
title: "Every approval card reaches the owner's Telegram chat with a one-tap link to that card in the app"
slug: "telegram-card-approval-buttons"
author: "echo (echo-one-decision-card)"
eli16-overview: "docs/specs/telegram-card-approval-buttons.eli16.md"
review-convergence: "2026-12-03T22:26:32.957Z"
review-iterations: 10
review-completed-at: "2026-12-03T22:26:32.957Z"
review-report: "docs/specs/reports/telegram-card-approval-buttons-convergence.md"
related-work-review-sha256: 66f96aaccdf7f9a8fae5d5952c6f6f06248fe8ddecaa654d69c0bc841fd09106
cross-model-review: "codex-cli:gpt-6.2-astra"
parent-principle: "The Person Decides; the Agent Does the Rest"
parent-principle-fit: "That standard says the person only approves or declines, and where they are needed the agent reduces it to one tap on the easiest surface. This spec brings each waiting approval card to the owner's Telegram chat with a link that opens that exact card in the app, instead of leaving the owner to find it."
approved: true
approved-by: "echo (echo-one-decision-card), self-approval of a converged spec: it amends neither the constitution nor a CODEOWNERS path (instar-dev Phase 0)"
approved-date: "2026-12-03"
---

# Every approval card reaches the owner's Telegram chat with a one-tap link to that card in the app

## Problem statement

On 1 December the agent sent Justin to a Work Board card to approve a new app version. He found no way to approve it there, and wrote (topic 141385, msg 152390, 2026-12-01 00:03 UTC): "There's no option for me to approve it on that card. Why we built such an incoherent system here? Just take my approval here as your approval". The agent promised that the card would get a real button, and then missed the date it gave (msg 152428). The version eventually ran on 3 December, after Justin approved it with Face ID in the iPhone app (card wc_770fed3bfa70fb8d, tap `wc:wc_770fed3bfa70fb8d:t:7f2f173cfc004167`). So the app's native Approve works today.

What is missing is the way there:
- No code sends a Work Board card to Telegram. The runtime posts only into the card's own app conversation (`WorkBoardRuntime.ts:27, 36`), and the agent is told to "say in one line in the conversation that the card is waiting" (`src/data/awareness/work-board-cards-instead-of-asking.md:5`).
- The only card link is a console link that needs the dashboard PIN (`workCardLink`, `messageLinks.ts:114`).
- The installed app cannot open a named card: builds 147 and 148 reject a `t=card` link (`AgentLink.swift:13, 50-53`, reported by the Apple app session on 2026-12-03).

**Rulings this spec follows.** Identity accepted owner-only Telegram Approve buttons for convergence (row 5d, 2026-12-03 13:08). It then ruled (13ed8b82, 13:49) that on Echo a tap forwarded through the lifeline is not owner proof:

> No. The agent-readable lifeline secret authenticates the forwarding route but lets an agent fabricate a forwarded owner tap. Require direct authenticated Telegram ingress in the approval trust boundary, or a signed receipt from isolated lifeline ingress with signing key and upstream Telegram credentials inaccessible to the agent and no arbitrary signing interface. [...] Until then, use the existing native approval route for row 5d.

The Chief of Staff accepted this cut on 2026-12-03 at 13:52 (8b05c882). Telegram Approve buttons come back through row 5k, the isolated lifeline ingress that Identity prefers (9912d838) and the Chief is staffing.

**Constitutional parent.** *Mobile-Complete Operator Actions*, and Justin's card standard of 2 December 11:22 PST: one card standard on every surface, with Telegram foundational and the permanent fallback. This change gives every approval card a Telegram presence that leads to the one place where it can be approved today. It adds no authority.

## Proposed design

### 1. The card notice

- **When: the same selection as Needs-you.** The notice reuses `approvalAsk` (`ownerNeedsSources.ts:144-151`), exported for this: status `needs-approval`, created, not redacted, no unknown records, no holds, not archived, not done, `approvalRequired && !approvalValid`, not agent-internal (`isAgentInternalCard`), with a valid `materialHash`. The notice adds one condition: no `work-board-notice` receipt exists for the card's current `materialHash` (any record with that hash, not only the latest, so an edit A→B→A is not resent). So Telegram and Needs-you always point at the same cards, and private agent work never reaches Justin's chat even though the default `every-agent-card` policy makes every agent card approval-required.
- **Where: one hook, plus reconciliation.** `WorkBoardRuntime.afterWrite` (`WorkBoardRuntime.ts:430`) is the single post-write funnel, for local writes (`onLocalWrite`, `:132`) and for peer records applied live (`:421`). It schedules a check for the card; a `policy` record, which names no card, schedules a check of every open card. At server start and on every lease acquisition, the holder runs the same check over every open card, so cards already waiting when this ships, and cards a previous holder never noticed, are sent too (subject to the pace limit below).
- **Who sends.** Only the lease holder: the check runs only while `WorkBoardRuntime.holdsLease()` (`:378`) is true, and again just before sending. `sendOwnerNotice` does not use the origin store's held-message retry (`OWNER_DM_RETRIED_HOLDS`, `TelegramAdapter.ts:2730`): a `lease-not-held` answer is returned as not sent, nothing is written, and no queue resends it later. The card stays eligible for the current holder's next check.
- **One snapshot per send.** The message text and the receipt both come from one immutable snapshot of the card taken when the send starts. If the card changes from A to B during the send, the receipt records A, and the next check selects B.
- **One dispatcher.** All checks (write-triggered, the 10-minute sweep, startup and lease acquisition) go into one in-process queue per agent on the holder, coalesced per card, and sends run one at a time; a card already being sent is not queued again. The hourly allowance is counted from the replicated receipts' `sentAt` in the last hour plus pending receipts, so a new holder after a clean handoff sees the six already sent once the receipts have synced to it; if it takes the lease before they arrive, delivery falls back to at least once and the hourly count may restart.
- **Delivery is at least once.** A receipt is written only after Telegram accepts the message. If the holder stops between acceptance and the receipt, the next holder sends the card again; repeated crashes in that window can repeat it again, so duplicates are possible but a card is never silently skipped. A failed or held send writes nothing; the card gets a next-attempt time 10 minutes later, and the dispatcher moves on to the oldest card that is due, so one failing card never holds up the others.
- **Pace and backlog.** A card is noticed after 2 minutes with no material change, so a burst of agent edits makes one message; the dispatcher arms a timer for the earliest such quiet-window deadline, so a lone write is sent about 2 minutes later, not at the next sweep. At most 6 notices per hour per agent, best effort: a crash after Telegram accepts a message and before its receipt can let the next holder send a seventh in that hour. Every trigger (a write, the sweep, startup, lease acquisition) wakes the same selection, which always serves eligible cards oldest first, so a waiting card is never overtaken by newer ones. Every 10 minutes the holder also revisits all eligible, unnoticed cards, oldest first, rechecks each against the selection, and sends as the hourly allowance returns, so a backlog drains without any new write. While cards are held back, one line each hour says "K more cards wait for you in the Instar app" with an **Open the app** button; the number held back is counted in the notice log.
- **The sender.** A new `TelegramAdapter.sendOwnerNotice(text, urlButtons)` sends to the owner's **private** chat with `{text, url}` buttons only, never `callback_data`, under the envelope `{ origin: 'automated', category: 'owner-decision', sourceContext: 'work-board-card-notice' }` (not `verified-mobile-approval`). `owner-decision` is a protected delivery category (`notificationCategories.ts:30`, from the cos-owner-decision-delivery spec), so quiet-by-default does not file it away. That spec names `sendOfferList` as the category's only producer and requires the envelope to be stamped in-process, never from request metadata; `sendOwnerNotice` becomes the second in-process producer under the same rule, and that spec's producer list is updated in this pull request. If the selectivity gate still answers `record` (`QuietRecordedError`), that counts as not sent: no receipt, and the card stays eligible. It escapes HTML like the owner-DM sender, so card text renders as plain text. The throwaway stand-in owner chat (`throwawayOwnerChat.ts:338`) gets the same method, so the test-agent tier can drive it. On Echo the lifeline owns polling, and sending needs no polling.
- **The text,** built only by the server from the folded card, escaped, and bounded to 3,500 characters after escaping (Telegram's limit is 4,096). Every variable field has its own budget after escaping: title 300, carrier 80, need 1,200 (cut with an ellipsis), done-when items share the rest, with items beyond what fits shown as "and N more". The closing line and the buttons are reserved first and never cut:
  - the title, the need, the done-when items and who carries it;
  - whether the card reaches outside the agent;
  - "Approve it in the Instar app; it asks for Face ID."
- **The buttons,** URL only, with no authority:
  - **Open this card:** `https://instar.sh/a#v=1&i=<agent id>&t=card&r=<card id>` (§2).
  - **Open the app:** `t=home`, because Justin's installed app (148) does not open `t=card`. Build 150 is the target.
  - Links need `agentLinks.enabled` (`AgentServer.ts:2717`, default off) and a readable identity (`readLinkIdentity`, `AgentLinks.ts:154-172`). If either is missing, nothing is sent: the dispatcher records one degradation naming the reason, and the cards wait in the app and Needs-you until links work, when the next check sends them normally. So every notice carries both links, and a receipt always means a linked notice. The hourly summary line is not sent while links are unavailable either. Echo turns `agentLinks.enabled` on as part of this rollout (dev-agent-live).
- **The receipt, kept out of the Work Board stream.** A Work Board record of a new type would stop an older machine's stream reader at that line (`JournalSyncApplier.ts:33`), so it could miss a later withdrawal on any card. Receipts therefore never enter the Work Board journal. They are a new replicated kind, `work-board-notice`, written through the generic `ReplicatedRecordEmitter` (`ReplicatedRecordEmitter.ts:156`) into the coherence journal. Each kind is its own stream, and a reader skips a kind it does not know without marking anything suspect (`JournalSyncApplier.ts:459`). Adding the kind means: the `JournalKind` union and `JOURNAL_KINDS` (`CoherenceJournal.ts:47, 65`); its `DEFAULT_RETENTION`, `nextSeq` and rate-cap entries; `ReplicatedKindRegistry.register` with a schema (`knownFields` `type`, `cardId`, `materialHash`, `sentAt`, `hour`, `heldBack`, and a `validate` that requires `cardId`, `materialHash` and `sentAt` when `type` is `card`, and `hour`, `heldBack` and `sentAt` when `type` is `summary`) (`ReplicatedRecordEnvelope.ts:481`); and a `WriteDomainRegistry` entry. Retention is 90 days. While a card stays eligible, a daily pass rewrites its current-hash receipt once it is 60 days old, so an unchanged waiting card is never re-noticed by expiry; a card that leaves the list (for example held) for more than 90 days and comes back unchanged, or a dispatcher outage longer than 30 days, can be noticed once more; that is accepted as a reminder, since the card is still waiting on Justin. Its impact tier is `'low'` (latest whole record wins, with a divergence flag): registration has no tier field (`ReplicatedRecordEnvelope.ts:449-456`), so a constant `WORK_BOARD_NOTICE_IMPACT_TIER = 'low'` is returned by the `tierOf` function in the reader setup, as the device-key ledger does, so two holders racing on one key never null the value or raise an owner attention item. Receipts are read back with `ReplicatedStoreReader.readAll` (`ReplicatedStoreReader.ts:139`), which has no index; the notice module keeps its own in-memory index, noticed hashes per card id and `sentAt` for the hourly count, rebuilt from `readAll` at start and lease acquisition and updated on each local write; because peer receipts can arrive later, the dispatcher also reads the exact receipt key (`ReplicatedStoreReader.read`) for the card's current hash, and for the hour's summary, immediately before each send, and recounts the last hour's receipts from `readAll` before each send so peer receipts that arrived after acquisition count toward the six. Record key `<card id>:<first 16 hex of materialHash>`, data `{ type: 'card', cardId, materialHash, sentAt }`. The hourly summary line writes a separate payload, `{ type: 'summary', hour, heldBack, sentAt }` with key `summary:<agent>:<hour>`, validated separately and indexed by hour; it is not counted against the six. A new holder that has the summary receipt does not repeat it; two holders racing can still both send it before either receipt lands; two holders racing write the same key. Its store switch `multiMachine.stateSync.workBoardNotice.enabled` defaults on, added for existing agents by a config migration. The dispatcher reads the store switch itself, never inferring it from an empty read (with the store off, reads return nothing, which looks like "nothing noticed"). If the switch is off, or the store reports not ready, the dispatcher sends nothing and records one degradation naming the reason. If Telegram accepts a message and the receipt write then fails, the holder keeps that snapshot in memory as a pending receipt, counts it toward the hourly allowance, does not resend the card, and retries the receipt write every minute until it replaces the pending entry (the same for a summary receipt); only a crash in that window can produce a duplicate. The Work Board fold, card version, `newestRecordAt`, `newestHlc` and the board-wide stamp are untouched. The notice reads the set of noticed hashes for a card from this store, and the selection adds `!noticedHashes.has(materialHash)`.

### 2. A `card` target for permanent agent links

- **The grammar,** agreed with the Apple app session on 2026-12-03 at 13:58: `t=card&r=wc_<16 lowercase hex>`, matching the card id pattern `/^wc_[0-9a-f]{16}$/` (`WorkCardStore.ts:108`). It takes no `c` field. It opens that card's detail, where the native Approve is.
- **Reuse of PR #3788.** Pull request #3788 (open as of 2026-12-03 14:00, failing two checks) (`feat/work-card-app-links`, opened 2026-11-24 for Justin's request that card links open in the app) already adds exactly this target: `card: ['r']` in `FIELDS` and `/^wc_[0-9a-f]{16}$/` in `validRef` (`src/core/AgentLinks.ts`). It also covers the instar.sh page (`site/public/a.js`), the shared vectors (`tests/fixtures/agent-link-vectors.json`) and the dashboard's card link. Its last real commit was in November; since then only nightly main merges, with the decision-audit check and one unit test failing. The Chief of Staff approved adopting it on 2026-12-03 at 14:02 (3d82d718), keeping its original author credit in the history and noting the adoption in the pull request body. This row adopts #3788: it fixes those two failures and lands it first. The notice in §1 is a second pull request on top of it. The app side is the Apple app session's build 150 (commit 8b2b4b5 enforces the same grammar).
- **Compatibility.**
  - Old apps reject `t=card` and show their invalid-link screen, so the notice also carries **Open the app**.
  - #3788's page shows "a work card" and an Open button to `instar://a#…t=card`. This row adds a second link on the page for `t=card`, "Open the app", pointing to `t=home`, for older apps.
  - #3788 also adds an "Open in Instar" control on the dashboard card (`dashboard/console/work-app-link.js`). It sits beside the web card, which stays open; on build 148 the app shows its invalid-link screen and the web card is still there. The existing dashboard card link (`workCardLink`) is unchanged.

### 3. What does not change

- Approval itself: the app's Face ID route, the dashboard PIN steps, the custom-code gate and GitHub reviews are all unchanged.
- No Telegram callback or button carries a decision. A typed reply is not an approval: Identity and Security kept typed and button approvals out of this design.

## Decision points touched

| Decision | Classification | Basis |
|---|---|---|
| Send a card notice (approval-required, not approved, material hash not yet noticed) | invariant | basis: external-constraint; evidence: card fold fields only, no judgment; a wrong decision costs at most one extra or one missing notice, and the card stays in the app and in Needs-you either way |
| Pace: 2 minutes quiet, at most 6 notices per hour, then one hourly line | invariant | basis: external-constraint; evidence: the counts are fixed numbers; a wrong value only delays or merges a pointer, and every card stays in the app and Needs-you |
| Accept a `t=card` link | invariant | basis: external-constraint; evidence: the shared grammar and card id pattern; the parser rejects anything else |

## Multi-machine posture

- **Notices:** sent by the lease holder, the one machine that owns the Telegram send path for the owner chat.
- **Receipts:** unified, as the replicated `work-board-notice` kind in the coherence journal. An older machine ignores the kind and nothing else it reads is affected. Mixed versions: a holder on a build without this feature sends no notices at all, so waiting cards are delayed until a capable holder reconciles them; separately, a crash between Telegram's acceptance and the receipt can produce a duplicate.
- **Links:** carry the agent's canonical id, never a machine, so they survive machine boundaries (permanent-agent-links spec).

## Frontloaded Decisions

- **No authority in Telegram until row 5k.** This spec ships only the notice and the link.
- **Two buttons,** because the installed app cannot open a card yet. The app home button can be dropped once Justin's installed build opens `t=card`; project row 5d-b holds that one-line removal.
- **Plain formatting** for the notice, so card text cannot alter rendering.
- **Delivery:** #3788 (link target, page, vectors) green and merged first; then the notice pull request. Both by Friday 4 Dec 18:00. The app side follows the Apple app session's build 150 date.
- **Rollback:** revert. A holder on the reverted build sends no notices, and older builds ignore `work-board-notice` records. When a build with this feature takes the lease again, it may resend a card whose receipt was never stored (the crash case above). Links with `t=card` already sent fall back as old apps do.
- **Milestones.** (1) Server: an approval card on Echo reaches Justin's chat with both links (verified from the sent message). This ends this run. (2) Phone: with build 150 installed, **Open this card** opens the card whose id matches the sent link, and his Face ID Approve settles it. Only milestone 2 closes the parent outcome (row 5d on the project plan stays open until then, tracked with the Apple app session's build 150).
- **Run boundary:** done when the pull request has merged and released, and an approval card on Echo has reached Justin's chat with both links (verified from the sent message). That is followed by build 150 opening it on his phone (app session).

## Open questions

*(none)*

## Related work

```related-work-json
{
  "observedAt": "2026-12-03T22:10:00Z",
  "paths": [
    "src/core/AgentLinks.ts",
    "site/public/a.js",
    "tests/fixtures/agent-link-vectors.json",
    "src/core/WorkBoardService.ts",
    "src/core/WorkCardStore.ts",
    "src/server/AgentServer.ts",
    "src/server/ownerNeedsSources.ts",
    "src/messaging/TelegramAdapter.ts",
    "src/core/WorkBoardRuntime.ts"
  ],
  "keywords": [
    "card link",
    "t=card",
    "telegram card",
    "owner DM",
    "needs you",
    "work board",
    "deferred delivery",
    "notification digest",
    "owner DM retry"
  ],
  "semanticScope": "Sending each approval-required Work Board card to the owner's private Telegram chat with a link that opens that card in the Instar app, carrying no decision",
  "mergedLookbackHours": 120,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "One Decision Card project plan rows 5d, 5d-a, 5d-b, 5k; Apple app rebuild session for build 150",
      "locator": "repo:.instar/state/handoffs/card-standard-audit/PROJECT.md",
      "matchCount": 2,
      "matches": [
        {
          "ref": "project one-decision-card row 5k",
          "decision": "set-aside",
          "reason": "Telegram approval taps through isolated signing lifeline ingress; this spec carries no decision, so 5k adds buttons later without changing the notice"
        },
        {
          "ref": "Apple app session build 150 (commit 8b2b4b5)",
          "decision": "reuse",
          "reason": "Native t=card route with the same grammar opens the card's existing Approve screen"
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "ls docs/specs for permanent-agent-links, work-board-*, needs-you-*, owner-needs-work-board-approval, telegram-button-approval; each read; ls docs/specs by delivery, dispatch, outbox, minimum build and catch-up terms (A2A durable delivery, cos-owner-decision-delivery, dedup-held-not-delivered were read; only the owner-decision spec applies)",
      "locator": "repo:docs/specs/permanent-agent-links.md",
      "matchCount": 5,
      "matches": [
        {
          "ref": "docs/specs/permanent-agent-links.md",
          "decision": "extend",
          "reason": "Its v1 grammar gains the card target that PR 3788 already adds"
        },
        {
          "ref": "docs/specs/telegram-button-approval.md",
          "decision": "set-aside",
          "reason": "Class-P button rule; this spec sends URL buttons only, no callback"
        },
        {
          "ref": "docs/specs/owner-needs-work-board-approval.md",
          "decision": "set-aside",
          "reason": "Needs-you lists the same cards in the app; the notice points at the card and changes nothing there"
        },
        {
          "ref": "docs/specs/cos-owner-decision-delivery.md",
          "decision": "extend",
          "reason": "Owns the protected owner-decision category this notice is delivered under; the notice sender becomes its second in-process producer and that spec's producer list is updated"
        },
        {
          "ref": "src/messaging/TelegramAdapter.ts sendOfferList (the owner-decision producer)",
          "decision": "reuse",
          "reason": "Compared for sharing: it sends offer lists to topics with callback buttons; only its in-process OWNER_DECISION_ENVELOPE stamping pattern is reused, since the notice goes to the owner's private chat with URL buttons"
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state open --limit 300 filtered by title words (agent link, card link, work board, telegram card, owner dm, needs) and dev:claim-check on the six paths; PR bodies searched (gh pr list --search) for outbox, recipient quota, rate limit, deferred send: no durable outbox with per-recipient quotas exists; PendingRelayStore is the Telegram relay retry queue for session replies, not owner notices",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 2,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3788",
          "decision": "reuse",
          "reason": "Observed open with two failing checks (decision-audit, one unit test); planned: adopted under row 5d-a and merged before the notice pull requests"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3824",
          "decision": "set-aside",
          "reason": "Face ID approval of code-owner pull requests in Needs-you; unrelated to card notices"
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "dev:claim-check over the six paths (merged since 2026-11-29); behaviour search: grep for readers of approvalRequired (ownerNeedsSources.ts, workBoardViews.ts, WorkBoardPickupController.ts, AuthorizationPolicy.ts) — only ownerNeedsSources selects owner-waiting cards; dev:claim-check also run on TelegramAdapter.ts and WorkBoardRuntime.ts, and grep for owner-DM retry queues (OWNER_DM_RETRIED_HOLDS is the only one; sendOwnerNotice opts out of it); behaviour search for shared outbound schedulers and rate limiters: NotificationSelectivityGate (category routing, no pacing), the owner-DM held-message retry (opted out), and the digest option (daily cadence, quiet feed only) — none paces or dedupes per card, so the dispatcher here is new",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matchCount": 1,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4178",
          "decision": "reuse",
          "reason": "Its approvalAsk selection (ownerNeedsSources.ts:144) is exported and reused, so the notice and Needs-you select the same cards; this row adds only delivery"
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "GET /projects (2026-12-03 14:17 PST, 2 registered projects) searched for card link, telegram card, owner notice, delivery scheduling, outbox, notification dispatch: none matched; the One Decision Card plan is the only related item",
      "locator": "repo:.instar/state/handoffs/card-standard-audit/PROJECT.md",
      "matchCount": 1,
      "matches": [
        {
          "ref": "project one-decision-card row 5d",
          "decision": "reuse",
          "reason": "This spec is that row"
        }
      ]
    }
  }
}
```

## Verification

- **Unit:**
  - Predicate: each excluded state (approval valid, agent-internal, redacted, archived, held, already noticed for this hash, including after an edit A→B→A) sends nothing; an outward and an inward approval-required card each send once.
  - Reconciliation: a card approval-waiting before startup is sent at startup and at lease acquisition; one already noticed for its hash is not.
  - Delivery: a failed send writes nothing and is retried after 10 minutes; an accepted send followed by a crash before the record makes one duplicate on the next holder, never zero.
  - Selection: the notice uses the same exported `approvalAsk` predicate as Needs-you over a mixed fixture board; separately, the dispatcher skips a card whose current hash has a receipt while Needs-you still lists it.
  - Snapshot: a card edited from A to B during a send records A; the next check sends B.
  - Receipts off: with the store switch off, nothing is sent across a restart and one degradation is recorded, even though reads return empty.
  - Racing receipts: two holders writing the same key with different `sentAt` resolve to one value with no attention item.
  - Pace crash: with the first five receipts synced to the successor and only the sixth missing, the successor sends at most one more that hour; with receipts not yet synced, the hourly count restarts and more than one extra send is allowed (the accepted at-least-once case).
  - Receipt failure: a receipt write failing after acceptance keeps the snapshot, counts toward the allowance (seven cards, no crash: the seventh waits), does not resend, and lands on the next retry.
  - Summary: card and summary receipts each round-trip through the registered production writer and reader, and a payload missing a field required by its `type` is rejected.
  - Fairness: with new cards arriving every few minutes, an older waiting card is sent before any newer one.
  - Links off: nothing is sent, including the hourly summary, and one degradation is recorded; when links return, the waiting cards are sent with both buttons.
  - Failure: while the oldest card waits 10 minutes to retry, the next due card is sent.
  - Summary: after a handoff in the same hour, the new holder does not repeat the summary line.
  - Lease: a non-holder never sends; losing the lease between check and send stops the send; a held send writes nothing and is not queued by the adapter; the next check sends it.
  - Pace: an edit burst within 2 minutes makes one notice; the seventh card in an hour goes to the hourly line, and the count is recorded.
  - Receipt: two holders racing write one key; a receipt leaves the card's fold, version, `newestRecordAt`, `newestHlc`, the board stamp and `approvalAsk` unchanged; a reader without the kind ignores it and keeps reading later records.
  - Backlog: seven eligible cards on a stable holder with no further writes: six are sent in the first hour, the hourly line names one more, and the seventh gets its own notice when the allowance returns.
  - Policy: a policy flip that makes cards approval-required schedules a check of every open card.
  - Quiet gate: a `record` answer from the selectivity gate writes no receipt and the card stays eligible.
  - Size: a 200-item checklist, and separately a 2,000-character title, both full of characters that need HTML escaping, render under the bound with the closing line and buttons intact.
  - Late receipt: a card receipt and a summary receipt arriving from a peer after the index was built but before selection stop both sends.
  - Expiry: an unchanged waiting card across 90 days and a restart is not re-noticed; one held for more than 90 days and released unchanged is noticed once more.
  - Quiet timer: a single write just after a sweep is sent about 2 minutes later.
  - Late peer receipts: with six peer receipts visible after acquisition, a seventh distinct card goes to the hourly line.
  - Dispatcher: a write-triggered check and the sweep racing on one card send once; after a clean handoff following six sends, the new holder sends none until the hour turns.
  - Sender: URL buttons only, no `callback_data`, the `owner-decision` automated envelope, a hostile title rendered as text.
  - Identity unreadable: nothing is sent and one degradation is recorded, the same as links off.
  - Links: `t=card` vectors added to `tests/fixtures/agent-link-vectors.json` for 15 hex, 17 hex and a `wx_` prefix, beside #3788's cases; `MAX_FRAGMENT` still bounds every valid link.
- **Integration:** creating an approval-required card on a server with the Telegram adapter stubbed sends exactly one owner notice after the quiet window, with the two URL buttons and the server-built text, and writes one `work-board-notice` receipt.
- **E2E:** production wiring. The notice path is wired, not null, and delegates to the real owner-DM sender.

## Maturation plan

- **test-agent-live:** a throwaway agent with the live-test demo bot. An approval card reaches the stand-in owner chat with both buttons. Both links open the right pages in a browser, and `t=card` lands on the page's card fallback.
- **dev-agent-live:** Echo on the Studio after the update. Justin's next approval card arrives in his chat. With build 150, **Open this card** opens it and his Face ID Approve settles it.
- **fleet:** ships with the release.
- **graduation criterion:** the three tiers pass on the exact head, and one real approval card reaches Justin's chat with working links.
- **dark-window:** none.
- **ladder:** workBoard.asks
