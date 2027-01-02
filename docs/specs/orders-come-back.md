---
title: "Orders come back: overdue orders, parked work, earlier decisions, the goal's number, a weekly frame review, and load on one session"
slug: "orders-come-back"
author: "echo"
status: "approved"
created: 2026-12-05
tier: 2
parent-principle: "Close the Loop"
sibling-principles: "Structure beats Willpower; Signal vs. Authority; The Agent Carries the Loop; Note It Now; Verify the State, Not Its Symbol; Quiet by Default; Testing Integrity; Agent Awareness; Migration Parity"
lessons-engaged:
  - "promise-reach-design (2026-07-28): a resurfacer over the whole commitment stock is a treadmill (+314 net rows per 28 days). This spec re-surfaces only ORDERS (dated, with a named assignee), never the whole stock."
  - "dated-commitment-reminder (2026-07-25): coverage must be a property of a scan, not of a registration step that can be skipped; send first, stamp after."
  - "chief-of-staff-stall-prevention (2026-11-28): the Chief's deadlines need a watch that checks at the recorded time. This spec is the small generic slice of that idea and must not build a second deadline lane."
  - "Missed work is picked up, not reported to the person (operator ruling of 18 November 2026, recorded agent-locally; PR 3833 carries it): orders never reach the person, and a stopped assignee is started."
  - "Round 1 of this review (5 December 2026): the pass must not ride a gate that is dark or dry-run where it matters."
  - "The 4 December dropped-directive audit: 36 orders, 5 done, 8 silently dropped, 4 tracked-but-overdue, 3 re-ordered as if new."
origin: "The operator's question of 4 December 2026: why weeks of work on the test and merge line needed the operator's own questions to surface the obvious fixes, and what gap in agent capability that reveals. The Chief of Staff answered on 5 December with six proposals, and the operator approved whatever is needed to unblock this work. Exact message references are kept in the authoring agent's local project record for this spec (its Orders Come Back handoff folder, provenance note), not in this public repository."
checked-against: "origin/main 1680e43f29 (5 December 2026, 11:56 PT); file:line references below are to that commit"
evidence: ".instar/state/handoffs/cos-restore/dropped-directive-audit-20261204.md (row numbers below refer to its table)"
eli16-overview: "docs/specs/orders-come-back.eli16.md"
review-convergence: "2026-12-05T21:15:43.635Z"
review-iterations: 6
review-completed-at: "2026-12-05T21:15:43.635Z"
review-report: "docs/specs/reports/orders-come-back-convergence.md"
related-work-review-sha256: 2174503b27a30b9a8107a24f13fe0e7b56c6b2c23fe945102e2f56aed8535cac
cross-model-review: "codex-cli:gpt-6.2-astra"
cross-model-review-reason: "gemini-not-authed; codex ran all six rounds and never returned a clean verdict; five round-6 design findings fixed after the cap, not re-reviewed"
approved: true
approved-by: "echo (authoring agent), 2026-12-05: converged at the Tier 2 cap with five round-6 design fixes disclosed as not re-reviewed; no constitution or protected-path amendment, so agent approval applies; build is pre-approved by the operator per the agent-local provenance note"
---

# Orders come back

Filed for the multi-reviewer spec review on 5 December 2026 by the Orders Come Back project session; revised after round 1. Nothing here is built. Every insertion point names a file and line at `origin/main` 1680e43f29. "Confirmed on main" lists what the code showed and what round 1 corrected; the last section lists what is still unverified.

The plain-language overview is in its own file, `docs/specs/orders-come-back.eli16.md`.

## Problem statement

The Chief of Staff's write-up names five causes. Each maps to rows of the audit.

1. **An order had nothing that brought it back.** Ten commitment rows were still "pending" days after their dates (rows 3, 9, 12, 19, 24, 29, 31, 32, 33), and seven orders never got a row at all (rows 1, 6, 12, 15, 21, and parts of 2 and 14).
2. **A set-aside decision carried no return date or number.** Rows 1, 9, 24, 28 and 36.
3. **Decisions were reversed or re-issued without the earlier one in view.** Rows 1, 28 and 29 were re-ordered on 4 December with no citation of the earlier outline, measurement or reason. In the same week a change merged against a written hold because the grouping method never read holds.
4. **The numbers stopped.** Rows 4, 5, 6, 15 and 16. Row 32 and row 36 were lost because the session that produced the only regular comparison was paused to save account quota.
5. **Nobody questioned the frame, and one session held everything.** Thirteen of the dropped or stalled items sat with one session (rows 1, 2, 7, 12, 14, 19, 21, 24, 29, 30, 31, 33, 36), which also held the only right to merge and every emergency on the line. The question that found the largest lever (why one full test run per change) came from the owner.

### What the live records show (read 5 December)

These readings explain why existing tracking did not catch the rows above. They matter more than the proposals, because they show the gap is narrow.

- Three audited rows were read from `GET /commitments/:id`. CMT-2442 has `softDeadlineAt` 3 December 02:00 UTC and `hardDeadlineAt` 3 December 08:00 UTC and is still `pending`. CMT-2408 and CMT-2572 have `nextUpdateDueAt` on 30 November and 1 December and are still `pending`. All three have `beaconEnabled: true`, `owner: agent`, `blockedOn: none`, and the same `topicId`. So the rows had dates and were enrolled. What they lack is any field naming the session that must do the work or the session that gave the order. The record's fields are `userRequest`, `agentResponse`, `topicId`, `sourceConversationKey`, `owner` (agent or user) and `ownerMachineId`. A commitment models a promise to a person in a conversation. It does not model an order from one session to another.
- The dated reminder (`commitments.checkInReminder`) is `enabled: true, dryRun: true` on the development agent, with 264 dated rows. In dry-run it sends nothing.
- `commitments.agentOwnedFollowthrough` is in dry-run. `commitments.promiseReview` has closures in shadow. `monitoring.goalRealignment` is in dry-run. PromiseBeacon output is internal by default.
- Project Momentum reports `enabled: false` on the development agent (`GET /work/projects/momentum/coverage`).
- The decision journal holds one row (`GET /intent/journal/stats`). Nothing writes to it as a side effect of deciding.
- The attribution trail is in `record` mode.
- The restored hourly pipeline report is a `prompt` job on a model (`pipeline-hourly-verification-report` in `.instar/jobs.json`). The quota pause gates AI jobs and lets script checks run, so this report can be paused again exactly as it was before.

The conclusion for design: do not add a tracker. Add the missing fields to the commitment, add one daily pass that returns overdue orders to the session that gave them, and move measurement off the pausable path.

## What already exists, and what is missing

| Proposal | Existing pieces it extends | State on the development agent, 5 Dec | What is missing |
|---|---|---|---|
| 1. Overdue order comes back | Commitments and `softDeadlineAt` ("A promised time is watched": a notice 30 minutes before, one late message to the person, `[promise overdue]` to a running session); `checkInAt` and the 5-minute server tick of the check-in reminder; creation chokepoint (a follow-through choice or `followThroughOptOutReason` is required); PromiseBeacon; `promise-review` job every 6 hours; The Agent Carries the Loop (`owner`, `blockedOn`, `POST /commitments/:id/transition`); inter-session `POST /messages/send`; Chief of Staff deadline watches (spec `chief-of-staff-stall-prevention`, draft, the development agent stopgap `cos-checkat.sh`); User Intent Alignment request ledger (spec converged 3 Dec, covers requests a person makes) | Rows had dates and stayed pending; reminder in dry-run; deadline checks done by hand per deadline | No issuer or assignee on a commitment. Nothing returns an overdue item to the session that gave the order. The existing overdue notice goes once, to the conversation's own session and the person. Changing a date needs no reason and leaves no count. |
| 2. Parking needs a return condition | `autoExpiryHold {reason}` on commitments and evolution actions (the reference says "a hold has no end date"); Project Momentum waits (require `reviewDeadline`, evidence, accountable party); `blockedOn: external` with dependency probes and a staleness window; `followThroughOptOutReason`; evolution proposals set aside with a reason; commitment and action auto-expiry sweeps | Holds have a reason and no return; Momentum is off | No "parked" state on a commitment or action. No return date. No return-on-a-number. A parked plan lives in a plan file (row 1) and nothing reads it again. |
| 3. Earlier decisions shown at decision time | Attribution paper trail (`GET /attribution/trace`, `/find`, `/resolve`, with distinct outcomes `found`, `not-found`, `unverifiable`, `unreachable`); decision journal (`POST /intent/journal`, principle required); conversation search with `partial`, `unsearched`, `failedMachines`; `GET /semantic/search`; the `dateMissing` pattern (a 201 answer that carries a hint); commitments list; Local Verify hold control; User Intent Alignment ledger | Journal has one row; trail in record mode; holds are free-form files | No lookup by subject across these stores. Nothing shows the result at the moment an order or reversal is recorded. Holds and parked reasons are not in any store a script can query by change number. |
| 4. Goal's number always measured | Queue Pace (hourly arrivals and completions per queue, verdicts, `unknown` when under 80% of hours were measured); Chief of Staff self-checkable done items (`PR owner/repo#N merged`, `page … contains`); Project Momentum node checks; quota-enforcement pause (script checks run, AI jobs gated); scheduled jobs that run as scripts; blocker lifecycle ledger; Growth and Milestone Analyst | Queue Pace covers five fixed queues; the pipeline's hourly report is a model job | No per-project goal number. No rule that its collection is off the pausable path. No signal when the collection stops or a dated target is missed without a close-out. |
| 5. Weekly frame review | Periodic goal re-alignment (hourly, checks work against the topic's goals); Project Alignment daily review (the development agent scripts; built-in version specified in `chief-of-staff-stall-prevention`, "Purpose alignment"); Ideas from similar projects (weekly, advice only); category overseer jobs; independent Chief of Staff watchdog (spec, daily project sample); spec-converge reviewers; `POST /docs` | All of these ask "is the work on goal" or "is it moving" | Nothing asks what the project treats as fixed. Nothing requires an answer to such a question. |
| 6. Emergencies and levers split | Chief of Staff project registry (one lead session per project); Project Momentum priority register; Parallel-Work Awareness; Work Board lanes; blocker lifecycle ledger; Queue Pace `bottleneck.kind` | The registry shows who leads a project, not what one session is carrying | No kind on an order (lever, emergency, routine). No count per session. No signal on concentration. |

## Related work

```related-work-json
{
  "observedAt": "2026-12-05T21:02:00Z",
  "paths": [
    "src/monitoring/CommitmentTracker.ts",
    "src/monitoring/lateNoticeCore.ts",
    "src/monitoring/CheckInReminderReconciler.ts",
    "src/core/ChiefOfStaffStore.ts",
    "src/server/routes.ts"
  ],
  "keywords": [
    "commitment",
    "late notice",
    "promise",
    "chief of staff",
    "intent alignment",
    "momentum",
    "decision journal",
    "park"
  ],
  "semanticScope": "Orders between sessions with dates, parking with a return condition, prior decisions at decision time, goal-number measurement, weekly frame review, load concentration per session",
  "mergedLookbackHours": 72,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "Chief of Staff registry on the development agent read 2026-12-05 20:46Z (22 projects); relevant: User Intent Alignment, Increasing Throughput, Pipeline Strategy",
      "locator": "evidence:agent-local-chief-of-staff-registry-2026-12-05T2046Z",
      "matchCount": 3,
      "matches": [
        {
          "ref": "project:user-intent-alignment",
          "decision": "extend",
          "reason": "Person-made requests stay in its ledger; an order serving a request carries requestId; different reader, no repeated sends."
        },
        {
          "ref": "project:increasing-throughput",
          "decision": "set-aside",
          "reason": "It is the session whose overload the audit names; it consumes proposal 6's signal but owns no overlapping design."
        },
        {
          "ref": "project:pipeline-strategy",
          "decision": "extend",
          "reason": "Its daily comparison and the hourly pipeline report are the model-run interpretation layer; proposal 4 supplies the model-free merges-a-day series underneath them, registered as the pipeline project's goal number."
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "docs/specs on main 1680e43f29 plus agent-local specs chief-of-staff-stall-prevention and user-intent-alignment",
      "locator": "repo:docs/specs",
      "matchCount": 5,
      "matches": [
        {
          "ref": "repo:docs/specs/overdue-promise-follow-through.md",
          "decision": "extend",
          "reason": "Its late notice would fire on orders; orders are excluded from the person-facing notice and its session handoff is reused, routed to the assignee."
        },
        {
          "ref": "repo:docs/specs/check-in-reminder-server-tick.md",
          "decision": "reuse",
          "reason": "The daily pass rides the same machine-local 5-minute tick and ownership rule."
        },
        {
          "ref": "repo:docs/specs/promise-reach-design.md",
          "decision": "reuse",
          "reason": "Its treadmill lesson sets the scope to orders only, never the whole commitment stock."
        },
        {
          "ref": "repo:docs/specs/queue-pace.md",
          "decision": "set-aside",
          "reason": "Fixed list of five queues; the goal number keeps its own ledger."
        },
        {
          "ref": "evidence:agent-local-spec-chief-of-staff-stall-prevention",
          "decision": "extend",
          "reason": "Deadline watches attach to an order by commitment id and own fallback actions; this spec owns only the plain late list."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "gh pr list open, searches: commitment, late notice, promise, chief of staff, intent alignment, momentum, decision journal, park",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 4,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3833",
          "decision": "extend",
          "reason": "Orders never carry topicId, so its person-facing pickup and reschedule never see them; its makePickUp becomes the start path for a stopped assignee once on main. Separate route family (/orders) avoids its parkedAt and reschedule shapes."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4220",
          "decision": "extend",
          "reason": "User Intent Alignment build; join on requestId only."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4132",
          "decision": "set-aside",
          "reason": "Momentum typed requests to the Chief of Staff handle approvals and escalations, not dated orders; no shared record."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3865",
          "decision": "set-aside",
          "reason": "Draft blocker-candidate ledger for project waits; parking here is on commitments and does not read or write it."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "gh pr list merged since 2026-12-02 for commitment, promise, chief, momentum, deadline",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matchCount": 1,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4120",
          "decision": "set-aside",
          "reason": "Momentum wait facets, dark; Momentum waits already require a review deadline and are left unchanged."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "Same Chief of Staff registry read; no project named orders, parking or follow-through other than this one",
      "locator": "evidence:agent-local-chief-of-staff-registry-2026-12-05T2046Z",
      "matchCount": 0,
      "matches": []
    }
  }
}
```

## Confirmed on main (1680e43f29), and what round 1 corrected

The first draft was written without the current source. Read at `origin/main` 1680e43f29, and then challenged by seven reviewers in round 1, these assumptions were wrong. The design below is built on what the code does.

| Assumed | What the code shows | Design consequence |
|---|---|---|
| The pass can ride the check-in reminder's tick. | `CheckInReminderTicker` (`src/monitoring/CheckInReminderTicker.ts:21`, built `routes.ts:42067-42101`) skips its whole run as `feature-dark` when the check-in reminder is off (`routes.ts:42071`), and its dry-run switch (`routes.ts:41957`, default true) suppresses all sends. The reminder is in dry-run on the development agent and off by default on the fleet. | The order pass has its **own** ticker and its **own** switch, `followThrough.enabled`. It shares no gate with the check-in reminder. |
| Orders can share the person-facing late notice with a carve-out. | `lateNoticeCore.ts` acts on any pending agent-owned row with a numeric `topicId`; open PR 3833 replaces it with a pickup path that starts sessions and messages the person's topic, and adds its own `parkedAt` and `reschedule {newTime, message}`. Old code after a rollback would see the same rows. | **An order never carries `topicId`.** Every person-facing path on main, in PR 3833, and in any older version filters on `topicId`, so orders are invisible to all of them by construction. No change to `lateNoticeCore.ts` or to PR 3833. |
| The existing handoff can reach the assignee. | `promiseHandoff.ts` finds a session by `telegram.getSessionForTopic(topicId)` on its own machine only, and its text says the user has been told (`lateNoticeCore.ts:236`). | Order notices are inter-session messages (`POST /messages/send`, `routes.ts:47250`, which already routes by `to.machine`) with their own template, sent to the machine that currently holds the recipient's conversation. |
| One machine can be chosen per conversation by the speaker election. | `SpeakerElection.decide` takes only a numeric Telegram topic, says "speak" on every Slack-holding machine, and is gated off on the fleet, where it answers "speak" on every machine (`SpeakerElection.ts:125`). Its header rules out recovery actions. | The pass has its own single-sender rule: only the machine holding the agent's writer lease runs the pass's sends and starts. Each message is addressed to the machine where the recipient's session runs. |
| Parking is a `to` value on the transition route; reassignment uses that route. | The transition route (`routes.ts:43302`) takes only `{owner, blockedOn, actionClass, supersededBy}`; the gate is `transitionState` (`CommitmentTracker.ts:1531`). | Orders get their own small route family under `/orders` (below). |
| A quota pause lets script jobs run. | Script jobs skip the quota check (`JobScheduler.ts:1230`), but the enforcement pause (`QuotaManager.ts:335` → `sched.pause()`) skips every job, scripts included (`JobScheduler.ts:1060-1062`). A server `setInterval` is touched by neither. | Goal-number collectors run on a server tick, never as scheduled jobs. |
| The goal number can live on the Chief of Staff binding, or on new replicated kinds. | Bindings are written only through the owner's confirmation path, and rewriting one changes its identity (`ChiefOfStaffStore.ts`, `BindingInput` `:520`). New kinds on the coherence-journal replication are gated per store to the development agent and off on the fleet. | No binding field and no new replicated kind. Every new record is written on one machine and read merged across machines (proxied on read), the way commitments already are (`commitmentsMeshRows`, `mergeCommitmentViews`). |
| Queue Pace can hold the series. | Its list is a fixed `as const` of five (`QueuePace.ts:37`), enforced at `queuePaceRoutes.ts:44`. | Own ledger. |
| A dedupe key lets the receiver drop a repeated message. | Inter-session messages have no idempotency key; each send gets a new id. | Pending before send, stamp after; attempts capped at three per key, so a crash loop delivers one list or notice at most three times in a day, then the key is stamped `gave-up`. |
| A past `hardDeadlineAt` expires a commitment. | No code does this (`CommitmentTracker.ts:368` comment; `PromiseBeacon.ts:1125`). | Not relied on. Reported as its own defect (see Left behind). |

Other confirmed insertion points: `Commitment` `CommitmentTracker.ts:68` (`softDeadlineAt` `:366`, `autoExpiryHold` `:189`, `originMachineId` `:435`); creation chokepoint `routes.ts:42396-42428` (a dated row needs `beaconEnabled` plus a `topicId`, or a `followThroughOptOutReason`); auto-expiry `sweepAutoExpiry` `:2287`, `autoExpiryDisposition` `:2485`, hold exemption `:2491`; deliver `routes.ts:43224`; withdraw `:43408` (reason required `:43413`); session-start hook `PostUpdateMigrator.getSessionStartHook()` `:21566`, preferences block `:21888-21915`; decision journal `src/core/DecisionJournal.ts`, server-side writes already made in `src/core/OrgActionCheck.ts:587-597`; `migrateConfig()` `PostUpdateMigrator.ts:19676`; caller identity patterns in `chiefOfStaffQuestionRoute.ts:3-5` (memory-scoped token resolves the session) and `geminiPaygRoutes.ts:12-14` (`X-Instar-Session` checked against live sessions, else `self-reported:<name>`).

## One deadline lane

Every date on a piece of work is `softDeadlineAt` on one commitment row. Nothing in this spec, the Chief of Staff deadline-watch spec or User Intent Alignment keeps a second date or timer for the same work.

- **Promises to a person** (overdue-promise follow-through on main; PR 3833 if it lands) are rows with a `topicId`. They keep their own person-facing path. Orders have no `topicId` and never enter it.
- **Chief of Staff deadline watches** (`chief-of-staff-stall-prevention`, converged 28 November, not built) add a typed fallback action at a deadline. That spec already models each deadline as a commitment with a linked watch, so a watch attaches to an order by the order's commitment id and reads its date. This spec owns "tell the issuer it is late, and start the assignee"; a watch owns "take this fallback action". When a watch exists for an order, the digest shows the watch's state on that order's line instead of a second line.
- **User Intent Alignment** (converged 3 December, PR 4220 open) tracks what a person asks for, and routes a stuck request to its session asking it to record work through `POST /commitments`. When that work is an order to another session, it is recorded through `POST /orders` with `requestId`. The ledger stays the person-facing view; the digest stays the session-facing view.

## Shared design

### One record: an order is a commitment with an `order` block

No new store. An order is a row in the existing commitment store, created only through the server's three order paths (`POST /orders`, a letter with `orderDueAt` in `POST /messages/send`, and the weekly frame-review job), with:

- `topicId` **absent** (see Confirmed on main), `owner: agent`, `blockedOn: none`, `softDeadlineAt` set;
- `followThroughOptOutReason: "order: followed through by the order pass"` set by the server. `POST /commitments` refuses a dated row with an opt-out (`routes.ts:42418-42421`), so orders are never created through it: `POST /orders` calls `CommitmentTracker.record()` directly, as the route itself does after validation. PromiseBeacon, which needs a `topicId`, never touches an order;
- `autoExpiryHold: {reason: "open order", setAt}` written in the same `record()` save (which is extended to accept it), so the age sweep on this or any older version never archives a confirmed open order. It is cleared when the order closes. Unconfirmed orders (proposal 1, step 2) carry no hold;
- one new optional field, `order`, holding everything order-specific, so no existing field name (including PR 3833's `parkedAt`) is reused:

| `order.` field | Meaning |
|---|---|
| `issuer` | `{conversationKey, session, verified}`. Set by the server: the session a memory-scoped token resolves to (`verified: true`, the only verified case); else the `X-Instar-Session` name resolved to its conversation key through the server's own registry (`verified: false`). A caller that cannot be resolved to a conversation key is refused (`order-unknown-issuer`), so no order exists that nobody can be shown. |
| `author` | Optional. `frame-review` for orders the weekly job makes; settable only by the server, never by a caller. |
| `assignee` | `{conversationKey}`. Validated at creation against the conversation registry; an unknown key is refused (`order-unknown-assignee`). Session names are never stored, because they die on restart. |
| `expectedResult` | Non-empty text, stored in full and shown clamped (see Fixed limits), plus an optional `doneCheck` in one of the two forms the Chief of Staff tracker already checks itself (`PR owner/repo#N merged`, `page URL contains "text"`). No sentence count. |
| `kind` | `lever`, `emergency` or `routine`. Required, no default. |
| `project` | The project key from the Chief of Staff registry. Required for `lever`; optional otherwise. Frame reviews and load shares count only orders with a project; unscoped orders are counted per assignee under "no project". |
| `subject` | `{text, refs[]}`. `refs` are exact handles (`pr:4257`, `file:path`, `project:key`, `cmt:2442`, `order:<id>`), at most 20. Optional; when given, ref matches drive proposal 3. |
| `history[]` | Every confirm, dismiss, link, reschedule, park, unpark, reassign, adopt, withdraw and deliver: an event id generated on the originating machine, actor (with `verified`), time, reason, old and new values. Append-only. |
| `park` | Present while parked (proposal 2). |
| `supersedes[]`, `continues[]` | Ids of earlier decisions this one replaces or carries forward; or `unrelatedTo[] {id, reason}` (proposal 3). |
| `requestId` | Optional link to a User Intent Alignment request. |

All free text is clamped, stripped of control characters and passed through the existing credential redaction before it is stored. Wherever it is shown to a session it is fenced as untrusted data, as `handoffContinuation.ts` already does.

### Routes

`POST /orders` records an order and queues its notice (proposal 1); `POST /orders/:id/confirm` and `/dismiss` settle an order that an older version read out of a message; `POST /orders/:id/link` records `continues`, `supersedes` or `unrelatedTo`. `CommitmentTracker.record()` is extended to accept and persist the `order` block and `autoExpiryHold` in one save, so neither is dropped. `GET /orders?issuer=&assignee=&state=open|overdue|parked|closed&ref=`. `POST /orders/:id/{deliver,withdraw,reschedule,park,unpark,reassign}`, each requiring `reason` (deliver requires `evidence` instead), each built on `CommitmentTracker.mutate()`, refusing a closed order with 409, and forwarding to the row's owner machine as PATCH does. `GET /follow-through/digest?conversation=` returns what that conversation's digest says right now. `GET /follow-through/load`. `POST /follow-through/pass` runs the pass now, idempotently.

When a lookup or action finds no current copy, it returns 503 with `order-not-readable` if the reader reports an unreadable computer or finds a matching record that the order moved. Otherwise a missing order returns 404 with `order-not-found`. A current copy takes precedence even if another computer could not be read. If this lookup error prevents a sent letter from closing the order, the receipt carries `orderNotClosed` and asks the sender to check again in a minute. A record of a move can remain after a closed order leaves the shared list, so another attempt may give the same answer.

**Who may act.** Any session may call any of these routes; nothing is refused on identity, because identity on a shared token is only partly provable. Every action records its actor with `verified`. Actions by someone other than the issuer (for withdraw, reassign, park) or the assignee (for deliver, reschedule) are listed in the issuer's next digest as "by X, reason ...". A delivery that names nobody is treated as the assignee's own and is not listed, because most assignees close without naming themselves; an unnamed withdrawal or new date is listed. The identity decides who is told, never what is allowed. The daily list goes to the session that named itself as the issuer, also when its name is not proven: between sessions of one agent it never is, so a list kept back for that reason reached nobody. A wrong name costs one list of other orders in one of the agent's own sessions; it starts nothing and closes nothing.

### One pass, unified

A server ticker, built in `routes.ts` beside the check-in ticker (with the start function and session lookups passed in through the route context) but independent of it, every 5 minutes, gated only by `followThrough.enabled`. No session, no model. The route `POST /follow-through/pass` and the ticker share one in-flight pass, as the check-in ticker already does. **Only the machine holding the agent's writer lease (`MultiMachineCoordinator.holdsLease()`, true on a single machine) sends, starts, or collects anything.** Every message is addressed with `to.machine` set to the machine where the recipient conversation's session runs, from the pool session list (`findRemoteSession`, `src/server/mobileSessionRoutes.ts:166`, which gives each session's platform, conversation id and machine; the conversation key is `<platform>:<id>`). If two machines briefly both believe they hold the lease, each may send one list that day; the sent-record (below) makes this visible, and it is accepted.

**Where orders live, on every agent (replication on or off).** Commitment replication is built only when `replication.enabled` is set, which the fleet does not set by default (`server.ts:6153`), so this spec cannot rely on it. Two rules make orders reachable without it: (1) **one writer**: every order write (`POST /orders` and every `/orders/:id/*` route) is forwarded to the current lease holder (`currentHolder()`) through a new signed machine-to-machine verb, `order-write` (fence class `work`; each mutation carries its own event id, so a retried mutation after a timeout is applied once), built whenever `followThrough.enabled` is on (independent of replication; the existing `commitment-mutate` verb is built only with replication and lacks create, park, reschedule, reassign and link). The origin machine resolves the issuer and places it inside the signed message; the lease holder takes `verified: true` only from a signed message whose origin resolved a memory-scoped token, never from a body or header field. A forwarded write carries `hop: 1` and is never forwarded again: a receiver that is not (or no longer) the holder and does not hold the row stores or applies it locally. The row is stored in the lease holder's commitment store, so nearly all orders sit on one machine. When the holder is unknown, unreachable, or answers without the verb (`no-handler`, a version-fence refusal, `route-missing` or `disabled`, as during a rolling update), the write is stored locally instead (the fan-out reads still find it), never refused, and the lease holder's pass adopts each such local order into its own store through `order-write` once the peer answers, after which the peer's copy becomes an adoption marker: it records the new holder, drops its `autoExpiryHold`, is left out of every list, the pass and the digest, forwards any further write to the holder, and is left for the age sweep to archive. Adoption is retried each pass until the peer accepts the marker. A test covers an adopted order delivered on the holder, then read after the holder's copy leaves the 30-day window: it is never listed as overdue and never picked up. If two copies of one id ever both carry changes, they settle by rule: `order.history` is append-only with an event id and time per event, so the copies merge as the union of events (event ids are generated by the machine where the write originates; confirm, dismiss, link and adopt are events too), and the order's state is the latest closing event (delivered or withdrawn beats any later reschedule or park, because a closed order is never reopened by a stale copy). Every other field (assignee, date, park) is the result of replaying the merged events in one fixed order: event time, then originating machine id, then event id; so two reassignments made apart settle on the same assignee whichever copy is read first, and a test replays them in both orders. Until adoption completes, a write to an id with two copies goes to every reachable copy, and no session is started for an order whose reachable copies disagree on whether it is closed. A test covers a lost create response, a lease move, edits on both copies, and reconnection; when the forwarded call's outcome is unknown, the caller retries with the same `retryId`, so no second order is made. The unconfirmed-order capture is always written locally, with its `retryId` set to the source message id, so a message send never waits on a peer; (2) **reads fan out**: the pass, `GET /orders` and the digest read the local store plus each peer's order rows, and ordinary commitments whose hold has a due `reviewBy`, through the existing signed peer read with `?scope=local` (the same fan-out the blocker pool read and project roster inventory use), windowed to open orders and orders closed in the last 30 days (an exact-handle lookup for proposal 3 asks peers by ref with no window, so a withdrawal older than 30 days on a peer is still found), with one shared 60-second cache per machine, where a peer answering 404 or `no-handler` (an older version) counts as holding no orders rather than as unreadable, so orders left on a former lease holder are still seen, and a write to such an order is forwarded to the machine that holds it. When `replication.enabled` is on, the replica is read instead of fanning out. A peer that does not answer is named in every list's coverage line ("orders on machine X could not be read"), never silently omitted, and the pass makes no start for an order when a peer that matters to that order (its row holder, or the conversation's topic owner) cannot be read.

The pass computes, per issuer conversation: overdue orders; orders closed or acted on by someone else; parked orders whose return came; orders rescheduled or parked three or more times; frame-review items with no disposition; goal numbers not measured; dated targets missed; load concentration (Chief of Staff only).

### One digest per issuer, once a day

At the issuer conversation's configured hour (default 08:00 local), the lease holder sends one inter-session message of type `info` to the session now serving that conversation, through `POST /messages/send` with `to.machine` set. It is a fixed template with no model text, free text fenced as data.

- **Order of lines:** days overdue, oldest first, so the oldest item is never the one pushed behind the remainder link. At most twelve lines, then "and N more" with a link to `GET /follow-through/digest`. (Twelve is a readability bound for a message read at the start of a working session; it drops nothing, because the remainder is one link away and the oldest are always shown. It is configurable.)
- **It gets louder.** An order on its seventh consecutive daily listing is copied, once, into the Chief of Staff's digest with the issuer named. An issuer that is the Chief of Staff gets the line marked "7 days".
- **When the issuer is not running.** The pass does not hold a stored copy. The session-start hook fetches `GET /follow-through/digest?conversation=<own>` (beside the preferences block, silent on 503 or empty), which computes the list from current state on whichever machine the session starts. A day where the session never starts is caught by the next rule.
- **When the issuer is gone.** An issuer conversation with no live session for 7 days has its open orders listed in the Chief of Staff's digest under "Orders from a conversation that has stopped". On an agent with no Chief of Staff they are never sent to the owner: each such order stays in its assignee's notices and pickup, which do not depend on the issuer, and appears in `GET /follow-through/digest` for any session that asks.
- **Record of sending.** A small ledger on the lease holder, `state/follow-through/sent.jsonl`, keyed (issuer conversation, local date) and (order, date, moment), written as pending with an attempt count before each send and stamped after acceptance; kept 30 days; read by fan-out like the orders, so a new lease holder sees the previous holder's ledger when it is reachable. Commitment rows are never written just because they were listed. A crash between send and stamp can repeat the send; attempts are capped at three per key, so at most three deliveries of one list or notice can happen in a day, after which the key is stamped `gave-up` and the list stays available by pull. A send the router plainly refused (nothing was delivered) does not use up an attempt: the key waits 5 minutes, doubling, at most 6 hours, before the next try, and gives up after sixteen refusals (amended 2026-12-09, CMT-2872). Rows read from another machine's ledger are validated before use and written to this machine's ledger. A lease move to a machine that cannot reach the old holder's ledger can repeat one day's list; that is accepted and visible.

A day with nothing to report sends no message.

### The assignee hears at the moment

At creation (proposal 1), 30 minutes before the date when the order was given more than an hour ahead, and when the date passes, the assignee's conversation receives an inter-session message with a fixed order template (never the person-facing text): what is owed, to whom, by when, the expected result, and the three ways to close it. If no session is serving the assignee's conversation when the date passes, the pass asks the existing start path to start one, once per order per date, as described in proposal 1, step 5.

## Proposal 1: an overdue order comes back by itself

**Failure it prevents.** Audit rows 3, 9, 12, 19, 24, 29, 31, 32, 33 (a row existed, its date passed, nothing happened); rows 1, 6, 15, 21 (an order given in a message with no record); rows 9 and 35 (dates moved three times unnoticed).

**Smallest change.**

1. **Giving an order is one call that records it; the lease holder sends it.** `POST /orders {assignee, softDeadlineAt, expectedResult, kind, project?, subject?, body?, retryId}` writes the row with its creation notice as a pending outbox entry in the same save, and returns. The creation handler never sends. The lease holder's pass is the only sender of outbox entries; the route triggers an immediate pass on the holder so the assignee hears within seconds, and a crash after the save is covered by the next pass. An order's id is derived from the issuer conversation and its `retryId` (a hash of the two), so a retried call yields the same id on whichever machine stores it, and the fan-out read collapses copies by id: a lost response followed by a lease move and a retry cannot make two orders. The issuer sees `priorDecisions` in the answer before anything is sent (proposal 3).
2. **A letter becomes an order through one field.** `POST /messages/send` takes `orderDueAt`, an ISO time with a zone that is still ahead. The order is recorded when the letter is sent: issuer the sender's conversation, assignee the receiver's conversation, expected result the subject, details the first 500 characters of the letter, and the letter's id. The answer carries `orderRecorded`, or `orderNotRecorded` with the reason. The letter itself names its order: a last line gives the number, the date and how to close it, and when the letter reached its receiver no separate notice of the new order is sent. For that the order is stored before the letter leaves, unconfirmed, and it counts once the letter has left; a letter that never left gives no order. A receiver that is not running on this machine is looked up after the send, so its letter carries no number and the separate notice comes. An answer alone does not close the order: only the receiver knows whether it says done or not yet. A value that is no such time, a time that has passed, and a letter that is also marked `"report": true` are refused with 400 before anything is sent. The same letter sent again to the same receiver stays one order; one letter to two receivers is two orders. The field says that this is an order; it proves nothing about the sender. A time in the text makes no order: read as one, it filled the store with rows that nobody had given, and the real orders could not be found among them. Rows that an older version read out of a letter keep `confirm`, `dismiss` and their end after seven days, and they stand in no morning list.
   **The letter with the result closes it.** `POST /messages/send` takes `closesOrder`, the number of one order. Once the letter is delivered, the server makes the ordinary `deliver` with the letter's id as the evidence, and the answer carries `orderClosed`. It does so only when the sender's conversation owes the order and the receiver's conversation gave it. Otherwise the letter stays sent, the order stays open, and `orderNotClosed` says why. Only the field counts, never a number in the text, because a question about an order is not its result. When the letter still waits for its reader, that answer holds the `/deliver` line that closes the order. The line at the end of an order letter and its notice name this way first.
   **Never confirmed is not open.** `GET /orders` shows a row nobody confirmed as `unconfirmed`, and `state=open` leaves it out. The row stays.
   **Commitment views.** A row that an older version read out of a letter stays visible in the issuer’s Orders view with its date and confirm or dismiss actions. Generic commitment list reads omit actionable deadline fields for an unconfirmed Order, including pre-existing records and replica views. The nested Order retains its proposed date. Deadline notices and the mobile overdue indicator use canonical Order replay. A confirmed Order becomes eligible immediately once its date has passed.

3. **Closing.** An order is open until delivered with evidence, withdrawn with a reason, or (for a frame-review item) given a disposition. Rescheduling with a reason keeps it open and re-arms both the due-soon and overdue notices for the new date; a test proves the order comes back when the new date passes.
4. **Daily return.** Every open order past its date appears in the issuer's digest each day until closed. An order rescheduled or parked three or more times is listed in its own section even while its date is in the future. Three is the point at which a date has been missed or moved more often than kept; it is a listing, not a refusal, and configurable.
5. **Pickup, not only listing.** When a confirmed order passes its date and no session is serving the assignee's conversation, the lease holder starts that conversation's session with the order message as its brief. For a Telegram-topic conversation that is `spawnSessionForTopic` (`src/commands/server.ts:1725`), passed to the pass as a dependency at boot, the same function the server already uses to start a topic's session. No start path keyed by an app or Slack conversation exists on main, so for those the order is listed to the issuer as "could not start: no start path for this conversation kind", and the assignee still receives the order message when its next session starts (the session-start fetch also lists orders owed by the conversation). It starts nothing while the quota enforcement pause is on, or while the owner has paused that project or conversation; it starts each assignee conversation at most once per day whatever the number of orders or reschedules; and it stays below `maxSessions` and the spawn limiter. The start follows the existing autonomous wake sequence (`AgentStopSurfacer.wakeTopic`, `src/commands/server.ts:27970` onward) with the reality checks the resume queue already applies (`ResumeQueueDrainer.validateReality`, `src/monitoring/ResumeQueueDrainer.ts:663-675`): it starts nothing if the pool session list shows a live session for the conversation on any machine (the order notice goes to that session instead); if a peer that matters to this conversation cannot be read (one that owns its topic, last ran its session, or holds the order row; an unrelated offline or older peer does not block it); if `claimTopicOwnershipOnSpawn` answers `owned-elsewhere`, `in-flight`, `lost` or `error` (it proceeds on `claimed`, `already-owned`, `dark` and `unwired`, as the existing wake sequence does; where the claim is `dark`, the fully read pool session list is the guard against a second session); if the operator stopped the conversation or the Chief of Staff stood it down; or if the project binding does not match. Each refusal is listed to the issuer with its reason. Where PR 3833's pickup (`makePickUp`) is on main and accepts the conversation's kind, the pass calls it instead. A start that is refused, paused or failed is listed in the issuer's digest with the reason, never retried in a loop.
6. **Age sweep.** Open orders carry `autoExpiryHold` (above), so they are never archived; the hold is removed when the order closes.

**How it avoids noise.** Scope is orders only. On the development agent that is tens of rows, not the 2,772 in the store; the whole stock stays with `promise-review`. No existing row becomes an order, so there is no backlog flood. One digest a day per issuer.

**Testing.**
- Unit: overdue predicate on each side of each clause; reschedule re-arms; the third reschedule or park lists; `retryId` returns the same order; free text clamped and fenced; an order has no `topicId` and is ignored by `isLateNoticeDue`; age sweep keeps an open order and releases a closed one.
- Integration: a letter with `orderDueAt` creates one order, a letter with only a time in its text creates none, and a wrong field is refused before the send; `POST /orders`, advance the clock, run the pass, read one digest; run again, read none; deliver, read none the next day; a second issuer never sees the first's orders; the person-facing send is never called.
- End to end: real server with `followThrough.enabled` and the check-in reminder **off**; a past-due order produces exactly one digest through the production send path, and a restart the same day sends none. A second case with the assignee not running confirms one start request.
- Multi-machine: two machines, only the lease holder sends; an order recorded on machine A whose issuer conversation now lives on machine B reaches B; a lease move mid-send repeats at most one list; a crash after the order is saved and before its notice is sent still notifies the assignee on the next pass.
- Wiring: the ticker, clock, message sender, lease check, start path and store are real, not no-ops.

## Proposal 2: setting something aside requires a way back

**Failure it prevents.** Rows 1, 9, 24, 28, 36: set aside with no date or number, then lost or re-ordered.

**Smallest change.**

1. `POST /orders/:id/park {reason, returnAt? | returnWhen?: {metric, op, value}, reviewBy}`. A reason and `reviewBy` are always required; `returnAt` or `returnWhen` is optional on top. `reviewBy` is any future date the parker chooses, with no upper limit: the guarantee is that the item comes back, not how soon. A `returnWhen` on a metric that stops reporting still returns at `reviewBy`.
2. The pass unparks when the date or the reading arrives. Unparking and writing the "came back" record (reason, trigger, reading, recipient) happen in one `mutate()` of the row's `order.history`, so a restart between unpark and digest cannot lose the return.
3. A parked order is not overdue. Each park counts toward the three-moves rule in proposal 1.
4. `autoExpiryHold` on ordinary commitments gains an **optional** `reviewBy`. Existing callers are not refused. The pass also reads ordinary commitments whose hold has a due `reviewBy` (a filtered read, not the whole stock), and sends one line to the session serving that commitment's conversation, as an inter-session message, never to the person.
5. Parking writes one decision-journal row from the server (decision, reason, return, subject), the same way `OrgActionCheck` already writes rows.

**Testing.** Unit: refused without reason or `reviewBy`; return on each side of the comparison; a stale metric still returns at `reviewBy`; unpark and record are atomic across a simulated crash. Integration: park, feed a reading that crosses, run the pass, read "came back" and the journal row. End to end: a parked order whose `reviewBy` is past is open again and listed.

## Proposal 3: earlier decisions are shown at the moment of deciding

**Failure it prevents.** Rows 1, 28, 29 (re-ordered with the earlier outline, measurement or reason unread), and a change merged past a written hold because the grouping script never read holds.

**Smallest change.**

1. `GET /decisions/prior?ref=<handle>&q=<text>` reads, in order: orders and commitments indexed by `subject.refs` (exact match, all states, with reasons); the local decision journal's last 90 days; and, with `q`, the existing semantic search. Every exact-handle match for a hold, a park or an open order is returned in full and never cut. Other matches are capped at five with `truncated: N` when more exist. The whole read has one time budget (default 2 seconds); what it could not reach is listed in `unsearched`, and every answer carries `coverage: complete | partial`, independently of whether anything matched. Coverage is computed only over the stores that can record a hold, a park or an order (the commitment and order rows, local and fanned out); the decision journal is advisory and a remote journal being unreachable is listed in `unsearched` without making coverage partial, so a healthy multi-machine agent answers `complete`; an empty answer with anything unsearched is `couldnt-check`, never "nothing found".
2. The answers to `POST /orders`, park, withdraw and reschedule carry `priorDecisions`, and for `POST /orders` they are computed before the notice is queued. When an exact `pr:`, `cmt:` or `order:` match (never a `project:` match) is an open hold, a park or an open order on the same handle, `POST /orders` records the order but holds only its creation notice until the issuer links it (`continues`, `supersedes` or `unrelatedTo` with a reason) through `/orders/:id/link`, or until the earliest of 24 hours, the due-soon moment, and one hour before the date; an order created less than an hour before its date, or already past it, is never held. The earlier decisions shown are capped at five, newest first, with a count of the rest. When the hold ends unlinked, the notice is sent with the earlier decision attached, so the assignee sees the hold or park before acting; due-soon and overdue notices and the pickup are never held (the hold always ends before the date, so no held order is ever overdue), and the first message the assignee receives about the order, whichever notice it is, carries the earlier decision, and a pickup brief also carries the earlier decision. This completes the record rather than refusing the decision; an unlinked order stays in the issuer's digest until linked. A meaning match never holds anything. If any are shown and the order sets none of `supersedes`, `continues` or `unrelatedTo` for them, the answer carries `unlinkedPrior: true` and the order is listed in the next digest under "Ordered again without linking the earlier decision" until linked.
3. **Continuations carry the history; shared tags do not.** A ref match only puts the earlier decision in front of the decider. Counts carry over only when the new order sets `continues: [id]` (at creation, or afterwards through `POST /orders/:id/link {continues|supersedes|unrelatedTo, reason}`): the new order then shows the earlier order's reschedule and park events, by their original event ids, and the three-moves rule counts them. Two different pieces of work in the same project never inherit each other's history. An order created on the same exact `pr:` or `cmt:` ref as a withdrawn order, without any link, is listed under "Ordered again without linking" until linked, so withdraw-and-recreate is visible.
4. Scripts use the exact-handle path (`?ref=pr:4275`), which uses no model. A script that groups or merges changes should call it before acting and treat any answer whose `coverage` is not `complete` as "do not act on this change this round". Instar's own built-in grouping is not changed by this spec; agent-side grouping scripts that merged past a hold are handed to their owning project (Left behind) <!-- tracked: CMT-2808 -->. For a hold to be found this way it must be recorded as a parked order or commitment with that ref; the awareness text says so.
5. The server writes journal rows for lever orders, parks, withdrawals and supersessions.

**Data and cost.** An in-memory index by ref, rebuilt on load and on each mutate; the journal read is a bounded tail, and the journal gains a retention of 180 days with the same archive rule as other ledgers. Meaning search ships live with the rest: its result is shown as "possibly related" in a separate list from exact matches, so a weak match at the moment of ruling is labelled as weak rather than withheld.

**Testing.** Unit: exact match in every state; holds never cut; `truncated` and `couldnt-check`; counts carried on re-create. Integration: order on `pr:1`, park it, order again on `pr:1`, read the park reason; semantic index down still returns exact results. Semantic correctness: realistic pairs that must match (merge train / grouped runs of ten) and must not (two unrelated orders sharing "verifier"), with the rate reported.

## Proposal 4: the goal's number is always measured

**Failure it prevents.** Rows 4, 5, 6, 15, 16 (numbers stopped, targets never closed), 32 and 36 (lost to a quota pause).

**Smallest change.**

1. A goal-number definition per project (label, unit, cadence, collector, optional dated targets) in a small store `state/goal-metrics/definitions.json`, written by the project's session or the Chief of Staff through `PUT /goal-metrics/:project`, read merged across machines with the newest write per project winning. It is not a binding field.
2. **Collectors.** A built-in (`merged-per-day` over the project's linked repositories, read the way the Chief of Staff tracker already reads merges) or a script. A script must live under the agent's `.instar/goal-collectors/`, is resolved with symlinks and `..` refused, runs with `execFile` (no shell), and must match the SHA-256 recorded when it was registered; a mismatch or a missing file records `unknown` with the reason. A registration that arrived by replication runs a script only after the local machine's copy matches that hash. A model-run collector is refused.
3. **Running.** A server `setInterval` beside the order pass, never a scheduled job, so the enforcement pause and project pauses do not stop it. One collector at a time, asynchronous, a 60-second timeout ending in SIGKILL, output capped at 4 KB, one number parsed. Collectors run on the lease holder.
4. **Readings** are appended by the machine that collected them to `logs/goal-metrics/<project>.jsonl`, keyed by project and cadence slot, and read merged across machines with one reading per slot, so a change of machine never splits the series. Collectors run on the lease holder. A failure is `unknown`, a zero is zero. Readings are kept 400 days.
5. **Signals.** The project's lead and the Chief of Staff get one digest line when three cadences pass with no reading, and one when a dated target passes unmet without a recorded close-out (new target with reason, or dropped with reason). Three cadences is the smallest gap that is not a single late or failed run; it is configurable.
6. Readings feed proposal 2's `returnWhen` and proposal 5's unit of worth. Interpretation stays a model job and may pause; the numbers do not.

**Testing.** Unit: script outside the folder, symlink escape, hash mismatch, timeout kill, output cap; zero vs unknown; staleness on both sides; target close-out. Integration: register, tick, read; scheduler in enforcement pause and readings continue; failing script gives `unknown` then the digest line. End to end: a reading lands with no session running and the scheduler paused. Multi-machine: writer moves mid-day and the series has one entry per slot.

## Proposal 5: a weekly "question the frame" review

**Failure it prevents.** Nine days of improving one full test run per change with nobody asking why one run per change; a fix worth ten merges a day untouched because it was nobody's question.

**Smallest change.**

1. One built-in weekly job, `frame-review-weekly`. For each project bound for more than seven days and not paused by the owner, it starts a fresh reviewer that is not the project's session and not the Chief of Staff, on a different model family where one is installed (the routing spec-converge uses). Reviewers run one at a time, counted under the spawn cap, spread across the week; a project skipped for capacity is retried the next day and recorded.
2. The reviewer sees only: the project's approved goal, the goal number's series, its open, parked and overdue orders, the count of `handoff` and `request` messages with no order id, and last week's review with its dispositions. Not the project's conversation.
3. It returns items ranked by worth. **The top three become orders**; any further items are recorded in the document only, so a long answer never loses the week. Each: the thing treated as fixed, the evidence, what breaking it would be worth in the goal number's unit (measured or estimated), and the cheapest test that would settle it within a day. A repeat must say what changed. Fewer than three, with a reason, is valid.
4. The result is one document per project. **Each of the top three items becomes an order** (`kind: lever`, issuer the Chief of Staff conversation, or the agent's lead conversation where there is none, with `author: frame-review` recorded on the order, assignee the project's lead conversation, date seven days out, expected result "disposition recorded"). So dispositions use the order routes: test it (deliver, with the new dated order's id as evidence), park it (which counts as this week's disposition: a parked review item is not listed as undisposed, and it returns on its `reviewBy` like any parked order), or withdraw with the reason it is rejected. No separate index.
5. The review never changes a priority, an existing order or a plan. Its top three items become new orders to dispose of the question (test, park or withdraw), issued for the Chief of Staff by the server itself, with the review recorded as its author: the weekly job is created server-side with the issuer set by the server to the Chief of Staff conversation (or the lead conversation where there is none) and `author: frame-review`; no HTTP caller can set `author: frame-review`, which is the protected claim. A caller that names the Chief of Staff's session through `X-Instar-Session` gets an ordinary unverified order, and the assignee's notice shows the issuer as unverified; only the internal job's orders carry the standing delegation. The ranked review is saved once per project and review week before any order is made, and each order's `retryId` is derived from project, week and rank, so a restart after the first order lands makes no duplicates. These orders are dated a week out and are picked up like any other order. Tests cover attribution and pickup.

**Cost.** One reviewer run per project per week, capped by `followThrough.frameReview.maxUsdPerRun` (default 2 US dollars) and counted in the existing usage ledger; a run that would exceed it is skipped and recorded. It is the only model spend in this spec, so a quota pause may delay it; the skipped week runs on release.

**Testing.** Unit: project selection; validator accepts any number of items with the four parts, orders only the top three, keeps the rest in the document; repeat rule. Integration: stub reviewer on a fixture project, read the document and the three orders; each disposition closes its order and writes a journal row. End to end: one bound project, the job runs, the lead's conversation gets the order messages. Semantic correctness: a fixture with a planted fixed assumption should yield an item naming it, scored and reported.

## Proposal 6: no single session holds both the emergencies and the long-term levers

**Failure it prevents.** Thirteen dropped or stalled items with one session that also held the only right to merge and every emergency.

**Smallest change.**

1. `kind` is required on every order (proposal 1), so counts are not starved by a default.
2. The lease holder computes, from the fanned-out order view, per assignee conversation: open and overdue levers, overdue orders of any kind, and emergencies given in the last seven days; and per project, each assignee's share of overdue levers. Coverage is shown: a peer it could not read is named.
3. **The judgement is the Chief of Staff's, from a stated floor.** The digest shows the Chief of Staff, once a day, any assignee that has at least one overdue lever and at least one emergency given in the window, with both counts and its share. That floor only decides what is put in front of the reader; it refuses nothing. The Chief of Staff answers by reassigning orders (`POST /orders/:id/reassign`) or by deferring the signal for that assignee (`POST /follow-through/load/:conversation/defer {reason, reviewBy}`), which hides only that assignee's load line until `reviewBy`. Deferring touches no order: their dates, overdue listings and pickups continue.
4. Creating a `lever` order for an assignee already shown in that list returns `assigneeLoad` with the counts. It is a hint, not a refusal.
5. The server never reassigns.

**Testing.** Unit: floor on each side; window arithmetic; cleared by reassignment; parked signal returns. Integration: orders that put one assignee on the list; read the load route, the digest line and the hint. Multi-machine: one project's orders split across two machines are counted once each.

## Ranking by value per effort, and build order

Effort is a builder's estimate for one session with tests, not measured.

| Rank | Proposal | Why this rank | Effort |
|---|---|---|---|
| 1 | 1. Orders come back (with pickup) | Everything else rides on the order record and the pass. | 1 to 1.5 days |
| 2 | 4. Goal number measured | The audit calls its absence the reason the rest went unseen. Independent. | 1.5 days |
| 3 | 2. Parking needs a way back | Rows 1, 9, 24, 36, including the largest lever. Same pass. | Half a day |
| 4 | 6. Load signal | One count on the same record. | Half a day |
| 5 | 3. Earlier decisions shown | Exact handles are cheap and cover scripts; meaning search on top. | 1.5 days |
| 6 | 5. Frame review | Needs 1, 2 and 4. Highest ceiling. | 2 days |

Build order: proposal 1 first, as its own pull request with all three test tiers (Monday 7 December 12:00); then 2 and 6 together; then 4; then 3; then 5. Until 5 ships, the Chief of Staff can run the review by hand weekly on its own agent; that stopgap is not the feature.

## Decision points touched

| Decision point | Classification | Basis, evidence, or floor and arbiter |
|---|---|---|
| Is this order overdue (open, `softDeadlineAt` past, not parked)? | invariant | basis: enumerable-domain; evidence: three durable fields and the clock, every combination enumerated in unit tests, no competing signal. |
| Has a parked order's return come (date passed, or a fresh reading crosses the stated comparison, or `reviewBy` passed)? | invariant | basis: enumerable-domain; evidence: the parker stated the comparison; the server only evaluates it; a stale reading cannot fire it and `reviewBy` always can. |
| Which machine sends and starts? | invariant | basis: external-constraint; evidence: the existing writer lease names exactly one holder at a time; the pass and its route share one in-flight run on that holder. |
| Is this an order? Does it carry `topicId`? | invariant | basis: irreversible-consequence; evidence: a person told about an internal order cannot be un-told; orders are created only by the server's order paths (`POST /orders`, a letter with `orderDueAt` in `POST /messages/send`, and the weekly frame-review job), none of which ever sets `topicId`. |
| What goes in today's digest, and in what order? | judgment-candidate | floor: every overdue order is always reachable (oldest shown first, remainder one link away); arbiter: the issuer session reading it; fallback: the session-start fetch, then the 7-day copy to the Chief of Staff; never the owner. |
| Should an order moved three times be shown early? | judgment-candidate | floor: it is shown, never refused; arbiter: the issuer; fallback: it is still listed when overdue. Three is configurable. |
| Has the goal number stopped (three cadences without a reading)? | judgment-candidate | floor: a line to the lead and the Chief of Staff, nothing blocked; arbiter: the lead, who records a close-out or a fix; fallback: the line repeats daily. |
| Is one session carrying both loads? | judgment-candidate | floor: the counts are shown when at least one overdue lever and one recent emergency coexist; arbiter: the Chief of Staff, who reassigns or parks with a reason; fallback: daily repeat, then the parked signal returns on its date. |
| Which earlier decisions match? | invariant for exact handles; judgment-candidate for meaning search | exact: basis: enumerable-domain; evidence: string equality on recorded handles. Meaning: floor: exact matches always shown in full and listed apart; arbiter: the deciding session; fallback: `couldnt-check` when a store is unreachable. |
| Should an order's creation notice wait for the issuer to link an earlier decision? | judgment-candidate | floor: only on exact `pr:`, `cmt:` or `order:` matches to an open hold, park or open order; holds only the creation notice; until the earliest of 24 hours, the due-soon moment and one hour before the date (never held when created within the hour or overdue); due notices and pickup never held; arbiter: the issuer's link; fallback: the notice is sent with the earlier decision attached. |
| Should the assignee's session be started for an overdue order? | judgment-candidate | floor: once per assignee conversation per day, below `maxSessions` and the spawn limiter, lease holder only; arbiter: the existing start function's own admission (`spawnSessionForTopic`) for Telegram-topic conversations; other kinds are listed, not started; fallback: listed as "could not start the assignee" to the issuer. |
| What does a project treat as fixed? | judgment-candidate | floor: validated shape, the top three items become orders and the rest are recorded; arbiter: an independent reviewer proposes, the project lead disposes; fallback: no review this week, recorded and re-run. |
| Is a script collector allowed to run? | invariant | basis: irreversible-consequence; evidence: running an attacker-chosen script is not reversible; folder, no-escape and hash checks are exact. |
| Close, reschedule, park, withdraw, reassign | judgment-candidate | floor: the server requires a reason (and `reviewBy` for a park), records the actor with `verified`, and tells the issuer; it never chooses; arbiter: the acting session; fallback: an order nobody acts on stays listed and is picked up when overdue. |

## Fixed limits

Signal and authority: every detector here signals. The only refusals are of incomplete or unsafe records: an order with no date, result, kind or known assignee; a park with no reason or `reviewBy`; a collector outside the folder or with a changed hash. One thing waits rather than refuses: a new order's creation notice, for at most a day, when it names the same change as an earlier hold or park; it then sends with that decision attached. A change (deliver, reschedule, park) to an order whose only copy sits on an unreachable machine is answered 503 naming that machine; "never refused" applies to creating an order.

| Limit | Basis | What it rejects |
|---|---|---|
| Twelve digest lines | Readability of a message read at session start; nothing is dropped (oldest first, remainder one link away); configurable. | Nothing; lines 13 and on are behind the link. |
| Three moves before early listing | The point at which a date has moved more often than it was kept; listing only; configurable. | Nothing is refused. |
| Seven days before copying to the Chief of Staff, and before an issuer counts as gone | One working week of daily listings; configurable. | Nothing is refused. |
| Three cadences before "not measured" | The smallest gap that is not one late or failed run; configurable. | Nothing is refused. |
| Five non-exact prior decisions | Response size at the moment of ruling; exact-handle holds and parks are never cut and `truncated` says how many more exist. | Only weak meaning matches past five. |
| 1,000 characters of free text per field shown in a notice; 20 refs | Bounded input for injected text; the full text is stored and one link away. | Nothing is refused: longer text is shown clamped with a link to the full order. |
| 60-second collector timeout, 4 KB output | A collector prints one number; a hung script must not hold the tick. | A script that needs longer records `unknown`. |
| Three frame-review items become orders | One week's disposition load for one lead; fewer is valid; more are kept in the document. | Nothing is lost: items past three are recorded, not ordered. |
| One day's wait for a creation notice on an exact match | Long enough for the issuer's next session to link the earlier decision; ends earlier at the due-soon moment or one hour before the date. | Nothing; the notice then sends with the earlier decision attached. |
| One pickup start per assignee conversation per day | One restart is enough to put the work in front of a session; more would loop on a failing start. | Further starts that day; the order stays listed. |
| Three send attempts per key per day | Bounds duplicates from a crash between send and stamp, since messages carry no idempotency key. | A fourth attempt that day; the list stays available by pull and the next day's key is fresh. |
| Sixteen refused sends per key, 5 minutes doubling to 6 hours apart | A refusal delivered nothing, so it should not burn the crash brake; the wait and the cap stop a router that never accepts. | A seventeenth refused try; the order stays on the issuer's list and the Chief of Staff copy. |
| 2 US dollars per frame-review run | The only model spend here; configurable and recorded in the usage ledger. | A run whose estimate exceeds it. |

## Multi-machine posture

Default unified, and every surface is unified:

- **Orders** are commitment rows written only on the lease holder and read by fan-out across peers (or from the replica where `replication.enabled` is on). Posture: unified by one writer plus proxied reads; an unreachable peer is named, never omitted. Writes to an order still held by a former lease holder are forwarded to it.
- **The pass** runs sends and starts only on the writer-lease holder, reads orders through the one-writer, fan-out rule in Shared design (or the replica where replication is on), and addresses each message to the machine hosting the recipient's session, so a moved conversation is reached where it now lives. Posture: unified (one sender, merged read).
- **Sent-records, goal-number definitions and readings** are written on one machine and read merged across machines (proxied on read), by the same fan-out as orders. No new replicated kind is added, so nothing depends on replication that is off on the fleet. A peer that cannot be read is named in the coverage line; readings are deduplicated by slot.
- **Goal-metric scripts** are files on each machine; the definition and its hash replicate, and a machine whose local file does not match records `unknown` rather than running something else.
- **Frame reviews** are documents plus orders, both already unified.
- **Prior-decision reads** report each machine or store they could not reach in `unsearched`. The decision journal stays the existing per-machine file; reading other machines' journals is not added here, and their absence is reported, never silent.

## Agent Awareness

A new entry, `src/data/awareness/orders-come-back.md`, written into every agent's instructions with no migration:

- to give another session work by a time, call `POST /orders`; it records and sends in one step;
- to set something aside, park it with a reason and a review date;
- read `priorDecisions` in the answer before ruling; record a hold on a change with that change's handle;
- what the morning list is, what `orderDueAt`, `orderRecorded` and `orderNotRecorded` mean, and what `unlinkedPrior` and `assigneeLoad` ask.

Four Registry First rows under a core heading ("What orders have I given that are late or parked?", "Was this decided before?", "Is this project's number being measured?", "Is one session carrying too much?") edit `generateClaudeMd()` (`src/scaffold/templates.ts:342`) with a matching content-guarded `migrateClaudeMd()` step (`PostUpdateMigrator.ts:10098`).

## Migration Parity

- `migrateConfig()`: add the `followThrough` block when absent, with `enabled: true`.
- `migrateClaudeMd()`: the four rows, behind content checks.
- Built-in job `frame-review-weekly` added to the built-in set.
- Session-start hook (always overwritten): the digest fetch beside the preferences block.
- Existing commitment rows are untouched. Old rows are never orders.
- Every migration is safe to run twice.

## Maturation plan

- **test-agent-live:** each proposal is driven end to end on a throwaway agent with two sessions and two machines before its pull request is called done: an order goes late and the issuer gets the list while the check-in reminder is off; a stopped assignee is started; a parked order returns; a re-order shows the earlier decision; the goal number keeps counting through a quota pause; a frame review creates three orders.
- **dev-agent-live:** live on the development agent as each proposal merges, with `followThrough.enabled: true` and no dry-run, because nothing reaches the operator (`ownerSummary: "none"`) and every send is an inter-session message.
- **fleet:** live with the release that carries each proposal; `followThrough.enabled` defaults to true on update through the config migration, and rollback is the same switch.
- **graduation criterion:** on the development agent over two weeks, every order given through the order paths is either closed or listed in its issuer's morning list (no order missing from both, checked against the commitment rows), no person-facing notice is ever sent for an order, and no duplicate pickup start is recorded.
- **dark-window:** none.
- **ladder:** not applicable: specification only; each proposal is rolled out when it is built, in build order (1, then 2 and 6, then 4, then 3, then 5), on the test agent, then the development agent, then the fleet, and carries its own Change class line then.

## Rollout and rollback

The operator has directed that work not be held back by limits with no concrete basis. On that basis, and on the merits, every part ships live once its three test tiers pass. The frame review spends model budget, and runs only where a standing project exists, under its per-run cap.

Rollback: `followThrough.enabled: false` stops the pass, the collectors and the job; orders stay as inert rows. A version rollback is safe by construction: older code ignores rows without `topicId` for person notices, and `autoExpiryHold` keeps the age sweep from archiving open orders.

Live proof before "done": a user-role run on a throwaway agent with two sessions drives each proposal through its real surface: an order goes late and the issuer gets the list while the check-in reminder is off; a stopped assignee is started; a parked order returns; a re-order shows the earlier decision; a paused scheduler still records the number; a frame review lands as three orders; an overloaded session is shown.

Carriers for the three tracked items above (frozen excerpts from the commitment registry, 2026-12-05):

> **CMT-2801** — "Orders Come Back takes it: separate small PR after the proposal 1 PR is open."
>
> **CMT-2808** — "Orders Come Back hands this to the owner of the agent-side grouping scripts after proposal 1 merges."
>
> **CMT-2809** — "Orders Come Back hands this to the session-lifecycle owner after proposal 1 merges."

## Frontloaded Decisions

1. An order is a commitment row with an `order` block and no `topicId`, created only by the server's three order paths (`POST /orders`, a letter with `orderDueAt`, the frame-review job). Not a new store, card or Momentum node: commitments are where orders were already recorded, and leaving out `topicId` keeps every person-facing path away from them on every version.
2. The date is `softDeadlineAt`. No new date field.
3. Orders have their own route family; the transition route is untouched.
4. The pass has its own ticker and switch, independent of the check-in reminder.
5. The digest is a fixed template with no model text, type `info`, pulled at session start rather than stored.
6. Identity decides who is told, never what is allowed.
7. Collectors are server-run, never model-run, never scheduled jobs.
8. The frame reviewer does not read the project's conversation, and its items are orders.
9. The server never reassigns, closes, reschedules or parks on its own. It may start a stopped assignee's session once per assignee conversation per day.
10. **The operator sees no late orders.** The operator gets nothing new by default; the counts (late, came back, closed) are available at `GET /follow-through/summary` for the Chief of Staff's own daily note. Basis: the operator's standing direction that missed work is to be picked up, not reported to them (agent-local provenance record). Config: `followThrough.ownerSummary: "none"`. The Chief of Staff carries this choice to the operator once with the converged spec; a different answer changes this setting only.
11. **Frame-review findings go to the project's lead and the Chief of Staff only.** A weekly page for the operator would need a ranking across projects that this spec does not design, so it is not built here; the Chief of Staff may raise it as its own proposal. Config: `followThrough.frameReview.ownerPage: false`.
12. **An overloaded session is shown to the Chief of Staff daily until work moves or a reason is parked; no order is ever refused for load.** A refusal would be a new authority on an unverifiable identity.

## Open questions

*(none)*

## Left behind

- `hardDeadlineAt` is documented as expiring a commitment, and no code does it. Not needed here; this project took it on as its own small change <!-- tracked: CMT-2801 -->.
- PR 3833's pickup (`makePickUp`) is the preferred start path for a stopped assignee once it is on main; until then the existing start path is used.
- The decision journal is per machine; a pooled journal read is later work, reported as `unsearched` meanwhile.
- A weekly page of frame-review findings for the operator (needs a cross-project ranking design).

## What could not be verified

- **A start path for app and Slack conversations.** None exists on main; this spec lists those orders instead of starting a session. Building one is handed to the session-lifecycle owner <!-- tracked: CMT-2809 -->.
- **A machine that is offline.** Orders it holds (from before it lost the lease) cannot be read until it returns; every list names it in its coverage line. This is the same limit promises have today, made visible rather than silent.
- **Why the existing overdue notice did not move the audited rows.** On the development agent the check-in reminder is in dry-run, which suffices to explain silence; it was not traced row by row.
- **The audit's limits carry over.** It did not read about 1,100 sent-message files, other sessions' logs or the Local Verify journal, so its counts are a floor.
- **Effort figures** are estimates.
