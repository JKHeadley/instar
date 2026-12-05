---
title: "Orders come back: overdue orders, parked work, earlier decisions, the goal's number, a weekly frame review, and load on one session"
slug: "orders-come-back"
author: "echo"
status: "draft"
created: 2026-12-05
tier: 2
parent-principle: "Close the Loop (Untracked = Abandoned)"
sibling-principles: "Structure beats Willpower; Signal vs. Authority; The Agent Carries the Loop; Deferral = Deletion; Verify the State, Not Its Symbol; Quiet by Default; Testing Integrity; Agent Awareness; Migration Parity"
lessons-engaged:
  - "promise-reach-design (2026-07-28): a resurfacer over the whole commitment stock is a treadmill (+314 net rows per 28 days). This spec re-surfaces only ORDERS (dated, with a named assignee), never the whole stock."
  - "dated-commitment-reminder (2026-07-25): coverage must be a property of a scan, not of a registration step that can be skipped; send first, stamp after."
  - "chief-of-staff-stall-prevention (2026-11-28): the Chief's deadlines need a watch that checks at the recorded time. This spec is the small generic slice of that idea and must not build a second deadline lane."
  - "The 4 December dropped-directive audit: 36 orders, 5 done, 8 silently dropped, 4 tracked-but-overdue, 3 re-ordered as if new."
origin: "The operator's question of 4 December 2026: why weeks of work on the test and merge line needed the operator's own questions to surface the obvious fixes, and what gap in agent capability that reveals. The Chief of Staff answered on 5 December with six proposals, and the operator approved whatever is needed to unblock this work. Exact message references are kept in the agent's local project record, not in this public repository."
checked-against: "origin/main 1680e43f29 (5 December 2026, 11:56 PT); file:line references below are to that commit"
evidence: ".instar/state/handoffs/cos-restore/dropped-directive-audit-20261204.md (row numbers below refer to its table)"
eli16-overview: "docs/specs/orders-come-back.eli16.md"
approved: false
review-convergence: null
---

# Orders come back

Filed for the multi-reviewer spec review on 5 December 2026 by the Orders Come Back project session. Nothing here is built. A first draft was written from the development agent's installed reference files and live server; this version was checked against the source at `origin/main` 1680e43f29, and every insertion point below names a file and line at that commit. The section "Confirmed on main" lists where the code differed from the draft, and the last section lists what is still unverified.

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
| 2. Parking needs a return condition | `autoExpiryHold {reason}` on commitments and evolution actions (the reference says "a hold has no end date"); Project Momentum waits (require `reviewDeadline`, evidence, accountable party); `blockedOn: external` with dependency probes and a staleness window; `followThroughOptOutReason`; evolution proposals "deferred with reason"; commitment and action auto-expiry sweeps | Holds have a reason and no return; Momentum is off | No "parked" state on a commitment or action. No return date. No return-on-a-number. A parked plan lives in a plan file (row 1) and nothing reads it again. |
| 3. Earlier decisions shown at decision time | Attribution paper trail (`GET /attribution/trace`, `/find`, `/resolve`, with distinct outcomes `found`, `not-found`, `unverifiable`, `unreachable`); decision journal (`POST /intent/journal`, principle required); conversation search with `partial`, `unsearched`, `failedMachines`; `GET /semantic/search`; the `dateMissing` pattern (a 201 answer that carries a hint); commitments list; Local Verify hold control; User Intent Alignment ledger | Journal has one row; trail in record mode; holds are free-form files | No lookup by subject across these stores. Nothing shows the result at the moment an order or reversal is recorded. Holds and parked reasons are not in any store a script can query by change number. |
| 4. Goal's number always measured | Queue Pace (hourly arrivals and completions per queue, verdicts, `unknown` when under 80% of hours were measured); Chief of Staff self-checkable done items (`PR owner/repo#N merged`, `page … contains`); Project Momentum node checks; quota-enforcement pause (script checks run, AI jobs gated); scheduled jobs that run as scripts; blocker lifecycle ledger; Growth and Milestone Analyst | Queue Pace covers five fixed queues; the pipeline's hourly report is a model job | No per-project goal number. No rule that its collection is off the pausable path. No signal when the collection stops or a dated target is missed without a close-out. |
| 5. Weekly frame review | Periodic goal re-alignment (hourly, checks work against the topic's goals); Project Alignment daily review (the development agent scripts; built-in version specified in `chief-of-staff-stall-prevention`, "Purpose alignment"); Ideas from similar projects (weekly, advice only); category overseer jobs; independent Chief of Staff watchdog (spec, daily project sample); spec-converge reviewers; `POST /docs` | All of these ask "is the work on goal" or "is it moving" | Nothing asks what the project treats as fixed. Nothing requires an answer to such a question. |
| 6. Emergencies and levers split | Chief of Staff project registry (one lead session per project); Project Momentum priority register; Parallel-Work Awareness; Work Board lanes; blocker lifecycle ledger; Queue Pace `bottleneck.kind` | The registry shows who leads a project, not what one session is carrying | No kind on an order (lever, emergency, routine). No count per session. No signal on concentration. |

## Related work

```related-work-json
{
  "observedAt": "2026-12-05T20:46:00Z",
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
      "matchCount": 2,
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
          "reason": "Promise follow-through rebuild adds POST /commitments/:id/reschedule; orders use that same route with a required reason, and its pickup path excludes orders like the late notice."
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

## Confirmed on main (1680e43f29)

The draft was written without the current source. Read at `origin/main` 1680e43f29, five of its assumptions were wrong, and the design below is corrected for each.

| Draft assumed | Main shows | Design change |
|---|---|---|
| The check-in tick is lease-gated to one machine. | `CheckInReminderTicker` (`src/monitoring/CheckInReminderTicker.ts:21`, armed at `src/server/AgentServer.ts:7856`) is machine-local by design (`docs/specs/check-in-reminder-server-tick.md:82-94`). Each machine handles only rows whose `ownerMachineId` is its own (`checkInReminderCore.ts:86`, `lateNoticeCore.ts:97`). | The pass is machine-local with the same ownership rule. The digest's once-a-day key lives on the order rows' owner machine (see Shared design). |
| Parking is a new `to` value on `POST /commitments/:id/transition`. | The transition route (`src/server/routes.ts:43302`) takes `{owner, blockedOn, actionClass, supersededBy}` and has no `to`. The gate is `CommitmentTracker.transitionState` (`CommitmentTracker.ts:1531`). | Parking gets its own pair of routes, `POST /commitments/:id/park` and `/unpark`, built on `mutate()` with the same terminal-status refusal (409) and owner-machine forwarding as the transition route. |
| A quota pause lets script jobs run, so a script job can collect the goal number. | Script jobs skip the quota check (`src/scheduler/JobScheduler.ts:1230`), but the enforcement pause (`QuotaManager.ts:335` calls `sched.pause()`) skips every scheduled job, scripts included (`JobScheduler.ts:1060-1062`). A server `setInterval` tick is touched by neither. | Collectors run on a server tick beside the check-in ticker, never as scheduled jobs. A test asserts collection continues while the scheduler is paused. |
| Queue Pace might take an extra queue. | `QueuePace.ts:37` is a fixed `as const` list of five, and `queuePaceRoutes.ts:44` rejects any other id. | The goal number keeps its own ledger. Queue Pace is not changed. |
| A commitment past `hardDeadlineAt` expires. | No code does this (`CommitmentTracker.ts:368` comment; `PromiseBeacon.ts:1125` says "handled elsewhere", and it is not). Only `expireSync` (`:2440`) sets `expired`, from the age sweep and `expiresAt`. | No reliance on `hardDeadlineAt`. The age sweep (`sweepAutoExpiry`, `:2287`; 21 days for agent rows, `autoExpiryDisposition` `:2485`) is the only path by which an open order could quietly leave; proposal 1 closes it. The missing hard-deadline expiry goes to its owner as a separate defect and is not fixed here. |

Other insertion points confirmed:

- **Commitment type:** `src/monitoring/CommitmentTracker.ts:68`. `softDeadlineAt` `:366`, `owner` `:150`, `blockedOn` `:152`, `autoExpiryHold` `:189` (`{reason, setAt}`, `src/core/types.ts:1964`), late-notice stamps `:350-364`, `originMachineId` `:435`.
- **Creation chokepoint:** `POST /commitments`, `routes.ts:42291`, checks `:42396-42428`. Its existing refusal returns 400 with a message and no error code; the new order refusal adds the code `order-needs-date-and-result`. `dateMissing` is built at `lateNoticeCore.ts:263` and attached at `routes.ts:42527-42534`.
- **Deliver and withdraw:** `routes.ts:43224` and `:43408`. Withdraw already requires `reason` (`:43413`).
- **Person-facing late notice and session handoff:** pure rules in `src/monitoring/lateNoticeCore.ts`, sending in `CheckInReminderReconciler.ts:245-330`, person send at `routes.ts:41998-42048`, session handoff in `src/monitoring/promiseHandoff.ts` (wired `routes.ts:41967-41972`), which finds the session by `telegram.getSessionForTopic(topicId)`.
- **Inter-session send:** `POST /messages/send`, `routes.ts:47250`; types in `src/messaging/types.ts:18`.
- **Caller identity:** the shared bearer token proves no session. Two patterns exist on main: a memory-scoped session token resolves to the calling session (`src/server/chiefOfStaffQuestionRoute.ts:3-5`), and an `X-Instar-Session` header is checked against live sessions and otherwise recorded as `self-reported:<name>` (`src/server/geminiPaygRoutes.ts:12-14`, `:166`).
- **Session-start fetch:** `PostUpdateMigrator.getSessionStartHook()` (`src/core/PostUpdateMigrator.ts:21566`); the preferences block is `:21888-21915`.
- **Chief of Staff binding:** `src/core/ChiefOfStaffStore.ts`, replicated kind `chiefOfStaff`, `BindingInput` `:520`, fields `:177-188`. It has no goal-number field today.
- **Decision journal:** `src/core/DecisionJournal.ts` (`decision-journal.jsonl`, `:246`); the server already writes rows itself in `src/core/OrgActionCheck.ts:587-597`, which is the pattern proposals 2 and 3 follow.
- **Migrations:** `migrateConfig()` `PostUpdateMigrator.ts:19676`. Agent awareness goes in a new `src/data/awareness/orders-come-back.md` entry, which reaches existing agents with no migration.

## One deadline lane

Three designs touch dates on work. They share one record and one clock, and each keeps a distinct job.

- **The date is always `softDeadlineAt` on a commitment.** An order is a commitment. This spec, the deadline-watch spec and User Intent Alignment never keep a second date or a second timer for the same piece of work.
- **Overdue promise follow-through** (`docs/specs/overdue-promise-follow-through.md`, approved, built on main in `lateNoticeCore.ts`) tells a *person* when a promise made to them in their conversation passes its time, and hands the promise to the conversation's session. It reads every pending agent-owned row with a `softDeadlineAt` and a numeric `topicId`. An order would match that predicate, so without a change the person in the issuer's conversation (on the development agent, the operator in the Chief of Staff conversation) would be told an internal order is late. Change: `isLateNoticeDue` and `isDueSoonNudgeDue` return false for a row with an `assignee`. For orders the same two moments, due-soon and overdue, go to the assignee's session through `handOffPromise`, resolved from `assignee` instead of `topicId`. The issuer hears in the morning digest. A person is never told about an order through this path.
- **Chief of Staff deadline watches** (`docs/specs/chief-of-staff-stall-prevention.md`, converged 28 November, not built on main) add a typed fallback action, a check of completion evidence at the deadline, and cross-machine acknowledgement. That spec already says each deadline is a commitment with a durable id and a linked watch. So a watch attaches to an order by the order's commitment id and reads its `softDeadlineAt`; it carries no date of its own. Plain "tell me when it is late" is this spec's digest. A fallback action is only the watch's job. When a watch exists for an order, the digest line shows the watch's state ("watch armed, fallback held") instead of a second line. This spec does not build watches, and it replaces the development agent's hand-run `cos-checkat.sh` only for checks that have no fallback.
- **User Intent Alignment** (converged 3 December, build in PR 4220, not on main) tracks requests a *person* makes and routes a stuck request to its owner session, asking that session to record it through `POST /commitments`. When that session records an order to serve the request, the order carries `requestId`. The ledger keeps the person-facing view and its own routing; the digest keeps the session-facing view. They send to different readers about different records, so neither repeats the other.

## Shared design

Three choices apply to all six proposals.

**One record.** An order is a commitment with an assignee. No new store. New optional fields on `Commitment`:

| Field | Meaning |
|---|---|
| `issuer` | `{ conversationKey, session? }` of the session that gave the order. Set by the server from the authenticated caller, never from text. |
| `assignee` | `{ conversationKey, session? }` of the session that must do it. The conversation key is the durable identity; a session name is resolved at send time through the project registry, because session names die on restart. |
| `expectedResult` | One sentence. Optionally a `doneCheck` in one of the two forms the Chief of Staff tracker already checks by itself (`PR owner/repo#N merged`, `page URL contains "text"`). |
| `kind` | `lever`, `emergency` or `routine`. Default `routine`. |
| `subject` | `{ text, refs[] }`. `refs` are exact handles: `pr:4257`, `file:path`, `project:key`, `cmt:2442`. |
| `redates[]` | Each change of `softDeadlineAt` on an order: old date, new date, reason, time. |
| `parked` | Present while parked. See proposal 2. |
| `supersedes[]` | Ids of earlier decisions this one replaces. See proposal 3. |

The date is the existing `softDeadlineAt`. No new date field is added; the commitment already has four.

**Who is calling.** `issuer` is set by the server, never from the body. It is the session a memory-scoped token resolves to; else the `X-Instar-Session` name when it matches a live session; else `self-reported:<name>`. The design gives the issuer no authority that a wrong name could abuse: it decides only who receives the digest. Withdrawal by a session other than the recorded issuer is allowed (the existing route requires a reason) and is shown in the issuer's next digest as "withdrawn by X, reason ...".

**One pass.** A server-side pass with no session and no model, run from the same 5-minute tick the check-in reminder uses (`CheckInReminderTicker`). Like that tick it is machine-local: each machine handles only orders whose `ownerMachineId` is its own, which is the machine the issuer recorded them on. It computes, per issuer: overdue orders, parked items whose return condition is met, orders re-dated three or more times, goal numbers that stopped, dated targets missed, frame-review items with no answer, and load concentration.

**One digest.** Once a day at the issuer's configured time (default 08:00 local, the Chief of Staff's existing note time), the pass sends one message to the issuer's session through the inter-session message path as type `info`. It is a fixed template with no model-written text. It has at most twelve lines across all sections, oldest and highest priority first, then "and N more" with a link to `GET /follow-through/digest`. If the issuer's session is not running, the digest is held and the session-start hook injects it when a session for that conversation next starts, the same way learned preferences are injected. A day with nothing to report sends no message. The digest key is issuer plus local date plus machine. It is written as pending before the send and stamped after acceptance (send first, stamp after, as the dated reminder does), so a retry replays the same key and the receiver can drop a repeat. An issuer whose orders sit on two machines (it moved mid-week) can get two lists that day, each naming its machine; that is accepted rather than adding a cross-machine reservation.

What the digest is not: it never goes to a person's conversation, never marks anything done, never moves an order, and never repeats an item within a day. The at-the-moment notice to the assignee reuses the existing `[promise due soon]` and `[promise overdue]` handoffs, routed to the assignee for orders (see One deadline lane). The division is: the assignee hears at the moment, the issuer hears each morning.

Configuration lives under one block, `followThrough`, with existence-checked defaults added in `migrateConfig()`.

## Proposal 1: an overdue order comes back by itself

**Failure it prevents.** Rows 3, 9, 12, 19, 24, 29, 31, 32 and 33: a row existed, its date passed, nothing happened. Rows 1, 6, 15 and 21: an order was given in a message and no row was made. Rows 9 and 35: dates moved three times with no one noticing.

**Existing mechanism it extends.** The commitment record (`CommitmentTracker.ts:68`), the `softDeadlineAt` late-notice rules (`lateNoticeCore.ts`), the creation chokepoint (`routes.ts:42396-42428`), and the check-in reminder's server tick (`CheckInReminderTicker`).

**Smallest change.**

1. `POST /commitments` accepts `assignee`, `expectedResult`, `kind` and `subject`. A row with an assignee is an order. An order without `softDeadlineAt` and `expectedResult` is refused with `order-needs-date-and-result`. This mirrors the existing rule that refuses a commitment with no follow-through choice.
2. An order is open until one of three things is recorded: delivered with evidence (`POST /commitments/:id/deliver`, existing), re-dated with a reason (`POST /commitments/:id/reschedule`), or withdrawn with a reason (existing withdraw, reason made mandatory for orders). The assignee may deliver or ask for a new date. Only the issuer may withdraw.
3. The daily pass lists, for each issuer, every open order past its date. It appears every day until one of the three is recorded. The line shows the order, the assignee, days late, and the count of re-dates.
4. An order re-dated three or more times is listed in its own section even while its new date is in the future.
5. The commitment auto-expiry sweep skips orders: `autoExpiryDisposition` (`CommitmentTracker.ts:2485`) returns "keep" for a row with an `assignee`, beside its existing `autoExpiryHold` check (`:2491`). An order can leave only by one of the three recorded closes. This closes the path by which a pending row whose date has passed is archived at 21 days with no result.
7. Orders are kept out of the person-facing late notice and get the moment-of-deadline handoff at the assignee instead (see One deadline lane). `isLateNoticeDue` and `isDueSoonNudgeDue` gain one clause each (no `assignee`); a twin pair for orders resolves the session from `assignee.conversationKey` and calls the existing `handOffPromise` inject. Both share the reconciler's existing caps and dry-run switch.
6. Orders given only in a message. The existing promised-update capture records a dated promise from a message the agent sends to a person. The same capture is extended to inter-session messages of type `handoff`: when the body names a time and no order id is attached, the `POST /messages/send` answer carries `orderMissing` with the time it found and the exact call that records it. This is a hint in the response, not a refusal, following the `dateMissing` pattern.

**Data model and routes.** Fields above, added to the `Commitment` interface as optional and carried by its existing replication. `POST /commitments/:id/reschedule {softDeadlineAt, reason}` (owner-machine forwarded like PATCH; this is the same route open PR 3833 adds for promises to a person, so whichever lands first adds it and the other extends it, with `reason` required for orders). A plain PATCH of `softDeadlineAt` on an order is refused with `order-redate-needs-reason` and the route to use. `GET /commitments/orders?issuer=&assignee=&state=open|overdue|parked`. `GET /follow-through/digest?issuer=` (what was or would be sent today). `POST /follow-through/pass` (run now, idempotent).

**How it avoids noise.** Scope is orders only: rows with an assignee. On the development agent that is tens of rows, not the 2,772 in the store. The whole stock stays with the `promise-review` job. One digest a day per issuer, twelve lines. On first run after migration no existing row is an order, because none has an assignee, so there is no backlog flood. Existing overdue rows are offered once to their conversation's session as a count with a link ("41 dated promises are past their date; mark the ones that are orders"), and never again.

**Testing.**
- Unit: the overdue predicate on both sides of every clause (assignee present or not, date before or after now, each of the three closes, parked or not); re-date without a reason refused; re-date count; auto-expiry skips an order; digest truncation at twelve lines with the right remainder count; no digest on an empty day.
- Unit: `isLateNoticeDue` and `isDueSoonNudgeDue` false for an order and unchanged for every non-order case in the existing table; the order handoff resolves the assignee, never the topic's session.
- Integration: create an order through the route, advance the clock, run the pass, read one digest; confirm the person-facing send was not called for the order; run the pass again and read none; deliver and read none the next day; a second issuer's orders never appear in the first issuer's digest.
- End to end: boot the real server with a past-due order and confirm the issuer's session receives exactly one message through the production path, and that a restart on the same day sends nothing.
- Wiring: the pass's message sender, clock, lease check and commitment store are the real ones, not no-ops.

**Out of scope.** Fallback actions when a deadline passes (deadline watches). Reviving a dead assignee session (PromiseBeacon escalation, Project Momentum). Judging whether the work is really done (the `doneCheck` uses the tracker's existing two forms; anything else is the issuer's reading). Draining the existing stock of undated rows.

## Proposal 2: setting something aside requires a return condition

**Failure it prevents.** Row 1: the merge train was ranked fifth with "pays only once first-run failures fall under about 12%" and no date; nine days lost. Row 9: "revisit once the M5 and Laptop are both verifying", no date. Row 24: parked with the owner's agreement, row never closed. Row 36: "re-read at 40 runs" was never read. Row 28: cancelled with a recorded reason, then reopened without it.

**Existing mechanism it extends.** The `POST /commitments/:id/transition` route, `autoExpiryHold`, and Project Momentum's rule that a wait must carry a review deadline.

**Smallest change.**

1. New routes `POST /commitments/:id/park` and `POST /commitments/:id/unpark` (the transition route on main has no `to` field; see Confirmed on main), and the same pair on evolution actions. Park is refused unless it carries a `reason` and a return condition. The return condition is `returnAt` (an absolute instant), or `returnWhen` (a registered goal number, a comparison and a value, for example first-run failure rate below 12), and in the second case also `reviewBy`, a backstop date no more than 30 days out. The backstop exists because a number that stops being measured must not strand the item.
2. The daily pass evaluates return conditions. When one is met, or the backstop arrives, the item is unparked and listed in the issuer's digest under "Came back", with its original reason and the reading that brought it back.
3. A parked item is not overdue and is not listed until then. That is the point of parking: silence with a guaranteed end.
4. `autoExpiryHold` gains an optional `reviewBy`. New holds require it. Existing holds with no date are listed once, as a count with a link, in the first weekly frame review of their project, and are otherwise untouched.
5. Parking writes one row to the decision journal from the server (decision, reason, return condition, subject). The agent does not have to remember to log it. This is what makes the reason findable later (proposal 3).

**Data model and routes.** `parked: { reason, returnAt?, returnWhen?: {metric, op, value}, reviewBy?, parkedAt, parkedBy }`. Park and unpark refuse a terminal row with 409 and forward to the owner machine, exactly as `transitionState` does. While `parked` is present the row is exempt from auto-expiry (the backstop guarantees it comes back). `GET /commitments/orders?state=parked`. No new store.

**How it avoids noise.** A parked item produces exactly one line, on the day it returns. A return on a number fires once when the comparison first holds, not on every reading.

**Testing.**
- Unit: park refused without reason; refused without a return condition; `returnWhen` refused without `reviewBy`; backstop beyond 30 days refused; condition met and not met on each side of the comparison; a metric with no fresh reading does not fire and the backstop still does; the item appears once.
- Integration: park through the route, feed a metric reading that crosses the value, run the pass, read the "Came back" line; confirm the journal row exists.
- End to end: real server boot with a parked item whose `returnAt` is past; the issuer gets it in the digest and the item is open again.

**Out of scope.** Parking by the server on its own judgement. Changing Project Momentum waits, which already carry a review deadline. Changing Local Verify holds, which are a run control and not a decision record. Number-based return depends on proposal 4; date-based return does not and ships first.

## Proposal 3: earlier decisions are shown before an order or a reversal

**Failure it prevents.** Rows 1, 28 and 29: re-ordered on 4 December as new, with the earlier outline, measurement and reason unread. The Chief of Staff ruled on the original bottleneck without reading its own note of 20 November. A lookup reported "no source" for an approval that existed in the conversation history. A change merged against a written hold because the grouping method never read holds.

**Existing mechanism it extends.** The attribution trace, the decision journal, conversation search, semantic search, and the response-hint pattern.

**Smallest change.**

1. One read, `GET /decisions/prior?q=<subject text>&ref=<handle>`, that queries in this order: orders and commitments by `subject.refs` (exact match, covering open, parked, withdrawn and delivered rows with their reasons); the decision journal; and, for words credited to a person, the attribution trace. With `q`, it also runs the existing semantic search over the same stores. It returns at most five items, each with what was decided, by whom, when, the reason, and a pointer to the record.
2. The answer always carries `searched` and `unsearched` lists. An empty result with an unsearched store is reported as `couldnt-check`, never as "nothing found". This is the rule conversation search and the attribution trace already follow, and it is the exact fault in the "no source" case above.
3. Placement at the moment of decision. The responses to creating an order, parking, withdrawing and re-dating carry `priorDecisions` from this read, computed from the order's `subject`. The agent sees it in the same tool result that records its ruling. Nothing is blocked. If earlier items are shown and the new order does not set `supersedes` or `continues` for at least one, the response says so in one field, `unlinkedPrior: true`, and the order is listed in the next digest under "Ordered again without linking the earlier decision" until linked or marked unrelated with a reason.
4. Exact-handle lookups for scripts. `GET /decisions/prior?ref=pr:4275` is deterministic and uses no model. A grouping or merge script calls it and reads any open hold or parked reason on that change. For a hold to be found this way it must be recorded as a parked order or a commitment with that `ref`, not only as a line in a file. The agent-awareness text says this plainly.
5. Server-side journal writes. Order creation with `kind: lever`, parking, withdrawal and reversal each write one decision-journal row automatically. The journal on the development agent has one row because writing it is voluntary. After this change it fills as a side effect.

**Data model and routes.** `subject` and `supersedes` on the commitment; `GET /decisions/prior`; a `priorDecisions` block on four existing responses.

**How it avoids noise.** It is a response field, not a message. Five items at most. The exact-handle path has no model call. The meaning search reuses the existing index with a short time budget; when it does not answer in time the field says `couldnt-check` and the write proceeds.

**Testing.**
- Unit: exact-handle match across each row state; ordering and the cap of five; `couldnt-check` when any store is unsearched and the result is empty; `unlinkedPrior` set and cleared.
- Integration: record an order with `ref pr:1`, park it with a reason, then create a second order on `pr:1` and read the first in `priorDecisions`; simulate the semantic index down and read `couldnt-check` with the exact-handle results still present.
- End to end: real server; create, withdraw with a reason, re-create on the same subject, confirm the withdrawal reason is in the response and a journal row exists for each step.
- Semantic correctness: realistic pairs that must match (merge train and grouped runs of ten) and pairs that must not (two unrelated orders that share the word "verifier").

**Out of scope.** Blocking a reversal. Proving who said what, which stays with the attribution trail. Replaying model gate decisions, which is the decision-replayability standard. Reading free-form hold files. Searching other agents' records.

## Proposal 4: the goal's number is always measured and the measuring cannot be paused

**Failure it prevents.** Row 6: hourly numbers ran for one day and stopped. Rows 4 and 5: targets with dates were never closed out or reset. Rows 15 and 16: a count to drive down and a wait time to measure, both abandoned. Rows 32 and 36: lost when the reporting session was paused for quota. The audit's seventh lever: the missing numbers are why the other six went unseen.

**Existing mechanism it extends.** Queue Pace's hourly ledger and its `unknown` rule; the Chief of Staff tracker's self-checkable items; the quota pause's existing distinction between AI jobs (gated) and script checks (run).

**Smallest change.**

1. A project binding in the Chief of Staff registry (`ChiefOfStaffStore.ts`, `BindingInput` `:520`) gains an optional `goalMetric`, replicated with the binding: a label, a unit, a cadence, and a collector. The collector is either a built-in (`merged-per-day` over the binding's linked repositories, read the same way the tracker already reads merges) or a script path that prints one number. A model-run collector is refused at registration. This is the structural form of "cannot be paused": the measuring never runs on the path a quota or priority pause gates.
2. The server runs collectors on its own `setInterval` tick, armed beside the check-in ticker in `AgentServer.ts`, with a timeout and no session. It is not a scheduled job: the enforcement pause stops every scheduled job, scripts included (`JobScheduler.ts:1060-1062`), and a server tick is outside it. Collectors run on the machine that owns the binding's lease for writing (one writer per binding), and and appends each reading to a per-project ledger. A failed or timed-out run records `unknown` with the reason. A genuine zero is recorded as zero.
3. Pauses. A quota pause, an agent-ordered priority pause and a project pause do not stop collection. During a pause the owner asked for, collection continues and nothing is raised.
4. The daily pass adds one digest line to the project's lead and to the Chief of Staff when no reading has landed for three cadences ("Merges a day has not been measured since Friday 14:00"), and one line when a dated target passed unmet with no close-out. A missed target is closed by recording a new target with a reason or dropping it with a reason. Until then it returns daily, like an overdue order.
5. The reading is available to proposal 2 as a `returnWhen` metric and to proposal 5 as the unit of worth.
6. Interpretation stays a model job and stays pausable. A report that names the largest constraint and its owner can sit on top of the ledger. If it is paused, the numbers are still there when it resumes.

**Data model and routes.** `goalMetric` and optional `targets[] {value, by, reason}` on the binding. `PUT /chief-of-staff/projects/KEY/goal-metric`. `GET /chief-of-staff/projects/KEY/goal-metric?since=` returns the series and coverage. Ledger at `logs/goal-metrics/<key>.jsonl`. Queue Pace is not used: its queue list is fixed at five (`QueuePace.ts:37`, refused by `queuePaceRoutes.ts:44`).

**How it avoids noise.** Collection is silent. The only messages are "the number stopped" and "a target passed", each one line in the existing digest, each once a day until closed. One number per project. A second number needs a second, deliberate registration.

**Testing.**
- Unit: model collector refused; timeout records `unknown`; zero recorded as zero; staleness at three cadences on both sides; target close-out states.
- Integration: register a script collector, tick, read the series; place the scheduler in quota pause and in project pause and confirm readings continue; make the script fail and confirm `unknown` plus the digest line after three cadences.
- End to end: real server boot with a registered metric; a reading lands with no session running.
- Wiring: the collector runner is not the job scheduler's AI path; asserted by running under an active enforcement pause.

**Out of scope.** Dashboards. Choosing the number, which is the project lead's with the owner's goal in view. Acting on the number. Machine-time attribution ("where the minutes went") as a built-in: on the development agent that is a script collector over the Local Verify journal; a general built-in is later work. Converting the development agent's current hourly model job is the development agent's own follow-up, listed in the build order.

## Proposal 5: a weekly "question the frame" review by an independent session

**Failure it prevents.** Row 1 and the write-up's fifth cause: for nine days every session improved one full test run per change and none asked why it was one run per change. The same morning a single such question found that 29% of test-machine minutes went to re-testing code that had already passed. Row 19: a fix worth ten or more merges a day sat untouched because it was nobody's question.

**Existing mechanism it extends.** The job scheduler, the Chief of Staff project registry, `POST /docs`, the spec-review habit of independent reviewers, and proposals 1, 2 and 4 for follow-through.

**Smallest change.**

1. One built-in weekly job. For each project bound in the registry for more than seven days and not paused by the owner, it starts a fresh session that is not the project's session and not the Chief of Staff's. Where the agent has more than one model family installed, it uses a different family from the project's session, by the same routing spec-converge uses for its outside reviewers.
2. The reviewer is given only: the project's approved goal, the goal number's series (proposal 4), the open, parked and overdue orders (proposals 1 and 2), and last week's review. It is not given the project's conversation, so it does not inherit the project's assumptions.
3. It must return exactly three items. Each has: the thing the project treats as fixed; the evidence that it is treated as fixed; what breaking it would be worth, in the goal number's unit, marked as measured or estimated; and the cheapest test that would settle it within a day. An item repeated from an earlier week must say what changed. A review that cannot name three says why, and that is a valid result.
4. The result is one document per project. The digest to the project's lead and to the Chief of Staff carries one line per project with the link.
5. Each item must get a disposition from the project's lead within seven days: test it (this creates a dated order with `kind: lever`), park it with a return condition, or reject it with a reason. An item with no disposition is listed daily after day seven, through the same pass. Dispositions are journaled, so next week's reviewer sees them.
6. The review proposes. It never changes a priority, an order or a plan. Priorities remain the owner's.

**Data model and routes.** `GET /frame-reviews?project=KEY`; `POST /frame-reviews/:id/items/:n/disposition {action: test|park|reject, …}`. Reviews are stored as documents plus a small index row. Job slug `frame-review-weekly`, with a catch-up policy of "run once if missed".

**How it avoids noise.** One document per project per week. One digest line per project. Three items, never more. The owner receives nothing unless open decision 2 says otherwise. Cost is one reviewer run per project per week under a per-project spend cap; this job is judgement, so a quota pause may delay it, and the skipped week is recorded and run on release.

**Testing.**
- Unit: project selection (age, owner pause); output validator (exactly three items, each with the four parts, repeat rule); disposition deadline arithmetic.
- Integration: run the job against a fixture project with a stub reviewer; read the document, the index and the digest line; record each disposition and confirm the order, the parked item and the journal row.
- End to end: real server with the job enabled and one bound project; the review document exists and the lead's session receives one line.
- Semantic correctness: a fixture project with a planted fixed assumption (one run per change, with a series showing re-test minutes) must yield an item naming it; scored on a small set of such fixtures and reported, not gated.

**Out of scope.** Daily alignment against the owner's words (Project Alignment). Reviewing code. Reviewing agents without standing projects. Letting the reviewer run experiments itself.

## Proposal 6: no single session holds both the emergencies and the long-term levers

**Failure it prevents.** The audit's first pattern: thirteen dropped or stalled items with one session (rows 1, 2, 7, 12, 14, 19, 21, 24, 29, 30, 31, 33, 36), which also held the only right to merge and every emergency on the line. Urgent work displaced important work every day and nothing showed it.

**Existing mechanism it extends.** The order record from proposal 1 (`assignee`, `kind`) and the daily pass.

**Smallest change.**

1. `kind` on an order: `lever` (changes the goal number over weeks), `emergency` (must be handled today), `routine`. The issuer sets it.
2. The daily pass computes, per assignee, open levers, overdue levers, and emergencies opened in the last seven days. It raises one line to the Chief of Staff when a session has at least three overdue levers and at least three emergencies in the window, or holds more than 40% of all overdue levers on a project. The thresholds are configuration. The line names the session and both counts.
3. The line returns daily until the Chief of Staff records one of two things: a reassignment (the existing transition, changing `assignee` on some orders), or "accepted" with a reason and a review date, which is a parked decision under proposal 2 and comes back on that date.
4. At assignment time, creating a `lever` order for a session already over the threshold returns `assigneeLoad` in the response with the counts. It is a hint in the tool result at the moment of deciding, and it does not refuse the order.
5. The server never reassigns work.

**Data model and routes.** `kind` on the commitment. `GET /follow-through/load` returns the per-session counts. No new store.

**How it avoids noise.** At most one line per overloaded session per day, to one reader. An agent with one session never sees it. Counts come from recorded orders only; the server does not infer emergencies from activity.

**Testing.**
- Unit: both threshold rules on each side; window arithmetic; cleared by reassignment; cleared by acceptance and returns on the review date.
- Integration: create orders through the route to put one session over the threshold; read the load route, the digest line and the `assigneeLoad` hint on the next lever order.
- End to end: real server; the Chief of Staff's session receives the line once.

**Out of scope.** Splitting exclusive rights such as merge custody; that is an operating decision the signal informs. Measuring a session's real capacity. Automatic balancing.

## Ranking by value per effort, and build order

Effort is a builder's estimate for one session with tests, not measured.

| Rank | Proposal | Value | Effort | Why this rank |
|---|---|---|---|---|
| 1 | 1. Overdue order comes back | Would have re-raised 9 tracked rows and forced a row for 7 untracked ones | About 1 day | Fields, one pass, one template. Everything else rides on it. |
| 2 | 4. Goal's number always measured | The audit calls its absence the reason the rest went unseen | 1 to 2 days | Small server tick plus a ledger. Independent of the others. |
| 3 | 2. Parking needs a return | Rows 1, 9, 24, 36, including the largest lever | Half a day for dates; half a day more for numbers after 4 | One transition and one clause in the pass. |
| 4 | 6. Emergencies and levers split | Names the structural cause behind 13 rows | Half a day | One field and one count once 1 exists. |
| 5 | 3. Earlier decisions shown | Rows 1, 28, 29 and the hold that was merged past | 1 day for exact handles and server-side journal writes; 1 to 2 more for meaning search | The exact-handle slice is cheap and covers scripts; meaning search can follow. |
| 6 | 5. Weekly frame review | Highest ceiling: the question that found 29% waste | About 2 days | Needs 4 for its unit and 1 and 2 for follow-through. |

Build order:

1. **Day 1.** Proposal 1: order fields, the three closes, the pass, the digest, the routes, the three test tiers, the template and migration entries. This retires the hand-run deadline checks for the plain case.
2. **Day 2.** Proposal 2 with date return, and proposal 6. Both are small additions to the same pass and record.
3. **Days 3 to 4.** Proposal 4. Then number-based return for proposal 2. On the development agent, re-register the pipeline's hourly counts as a script collector and keep the model job for interpretation only.
4. **Day 5.** Proposal 3, exact handles and journal side effects. Meaning search after.
5. **Days 6 to 7.** Proposal 5.

Until proposal 5 is built, the Chief of Staff can run the frame review by hand each week as an ordinary scheduled job on the development agent. That is a stopgap for one agent and is not the feature.

## Decision points touched

| Decision point | Class | Basis |
|---|---|---|
| Is this order overdue, parked, due back, or re-dated three times? | invariant | Arithmetic over durable fields. No model. |
| What goes in today's digest, and in what order? | invariant | Fixed template, fixed cap, oldest and highest priority first. |
| Has the goal number stopped, or a target passed? | invariant | Reading times against cadence and dates. |
| Is one session carrying both loads? | invariant for the count; judgement for the response | The server counts. The Chief of Staff decides, and must record a decision. |
| Which earlier decisions match this subject? | invariant for exact handles; judgement-candidate for meaning search | Floor: exact handles always searched, coverage always reported. Fallback: `couldnt-check`. |
| What does this project treat as fixed? | judgement | An independent reviewer; output shape validated; never authoritative. |
| Close, re-date, park, withdraw, reassign | judgement by the issuer or assignee | The server requires a reason and records it. It never chooses. |

Signal and authority: every detector here signals. The only refusals are at creation (an order with no date or result, a park with no way back, a model-run collector). Those are refusals of an incomplete record, not of an action.

## Multi-machine posture

Unified. The fields live on the commitment and inherit its replication. The pass is machine-local, as the check-in reminder is (`docs/specs/check-in-reminder-server-tick.md:82-94`): each machine acts only on orders whose `ownerMachineId` is its own, so no two machines speak for one order. The digest key (issuer, local date, machine) makes a retry a no-op. Goal-metric collectors run on the binding's current writer machine; a script collector that needs a particular machine declares it, and a reading from an unreachable machine is `unknown`. The prior-decisions read reports each machine it could not reach in `unsearched`. Frame-review jobs follow ordinary job placement.

## Agent Awareness

One new entry, `src/data/awareness/orders-come-back.md` (format per `src/data/awareness/README.md`), written into every agent's instructions as a feature note, in plain words:

- When I tell another session to do something by a time, I record it as an order (`POST /commitments` with `assignee`, `softDeadlineAt`, `expectedResult`); when I change its date, I give the reason through the re-date route.
- When I set something aside, I park it with its way back.
- When I am about to rule on something, I read `priorDecisions` in the response before I send the ruling; when I record a hold on a change, I record it with the change's handle so scripts can find it.
- What the morning list is, and what `orderMissing`, `unlinkedPrior` and `assigneeLoad` ask of me.

Registry First rows ("What orders have I given that are late or parked?", "Was this decided before?", "Is this project's number being measured?", "Is one session carrying too much?") are rows under a core heading and so edit `generateClaudeMd()` (`src/scaffold/templates.ts:342`) with a matching `migrateClaudeMd()` step (`PostUpdateMigrator.ts:10098`).

## Migration Parity

- `migrateConfig()`: add the `followThrough` block if absent.
- `migrateClaudeMd()`: add the four Registry First rows behind content checks. The awareness entry needs no migration.
- Built-in job `frame-review-weekly` added to the built-in job set; existing agents receive it on update.
- Session-start hook (always overwritten; `getSessionStartHook()` `PostUpdateMigrator.ts:21566`) fetches a held digest for the session's conversation, in a block beside the preferences fetch (`:21888-21915`), silent on 503 or empty.
- No change to existing commitment rows. The new fields are optional and absent on old rows. Old rows are never treated as orders.
- Every migration is safe to run twice.

## Rollout

The operator has directed, for another build that split itself into dark phases on 1 December 2026, that work not be held back by limits with no concrete basis. On that basis, and on the merits, the default is live for all agents once the three test tiers pass. The concrete exceptions:

- **Meaning search in proposal 3** ships after the exact-handle slice, because its match quality on real decisions has not been measured and a wrong "related decision" at the moment of ruling is worse than none. It is the only part held back, and its condition is a measured match rate on the fixture pairs.
- **Proposal 5** runs only where the Chief of Staff registry has a standing project, and under a per-project spend cap, because it is the only part that spends model budget.

House format asks for a maturation plan, so in its terms: **test-agent-live** is a throwaway agent with two sessions exercising each proposal's end-to-end case; **dev-agent-live and fleet** are at merge; **dark window** is none, except the two items above; **graduation criterion** for those two is stated with them; **ladder** key `followThrough.enabled`. Rollback is turning that key off: the pass stops, the fields stay and are inert.

Live proof before "done": a user-role run on a throwaway agent drives each proposal through its real surface (an order goes late and the issuer's session receives the list; a parked item returns; a re-order shows the earlier decision; a paused scheduler still records the number; a frame review lands and asks for dispositions; an overloaded session is named), with pass or fail recorded.

## Frontloaded decisions

1. An order is a commitment with an assignee, not a new store, not a Work Board card and not a Momentum node. Commitments are where the Chief of Staff's orders were already being recorded, and Momentum nodes are writable only by the project's own session.
2. The date is `softDeadlineAt`. No fifth date field.
3. Parked is a sub-object reached through the existing transition route, with status left as `pending`, so that code switching on status is untouched. Reviewers may prefer a status value; the cost is every status switch in the tracker.
4. The digest is a fixed template with no model text, sent as `info` so it raises no acknowledgement escalation.
5. Orders are exempt from auto-expiry.
6. Measurement collectors may not be model-run. Interpretation may.
7. The frame reviewer does not read the project's conversation.
8. The server never reassigns, parks, closes or re-dates on its own.

## Open decisions

Three questions for the owner. The build follows the recommended option for each. The Chief of Staff puts them to the operator once, on one short page, with the converged spec (project brief, 5 December); this project does not ask him directly. A different answer changes configuration defaults only, not the design.

**1. Should you see late orders at all?**
- A. No. Agents handle them among themselves. Your morning note gains one line with three counts: late, came back, closed. (Recommended.)
- B. Yes, but only orders more than seven days late, listed in your morning note.
- C. Nothing at all, not even the counts.

**2. Who reads the weekly "question the frame" findings?**
- A. Only the project's lead session and the Chief of Staff.
- B. Those, plus one weekly page for you with the three findings judged most valuable across all projects. (Recommended, since these are the questions you asked on Friday.)
- C. Those, plus every project's three findings sent to you.

**3. When one session is carrying both the emergencies and the long-term work, how firm should the system be?**
- A. Tell the Chief of Staff every morning until it moves work or records why not. (Recommended.)
- B. The same, and also refuse to assign that session any new long-term item until it is under the limit.

## Left behind, on purpose

- Fallback actions on a missed deadline, cross-machine watch acknowledgement and session restoration: Chief of Staff deadline watches and Project Momentum.
- Requests a person makes of the agent: User Intent Alignment.
- Who said what: the attribution trail.
- Draining the existing stock of undated commitments: `promise-review`.
- Turning on features that are in dry-run on the development agent (dated reminder, agent-owned follow-through, goal re-alignment, Project Momentum). Each has its own graduation. This spec does not depend on any of them, and the readings above suggest each deserves its own review.

## What could not be verified

- **Why the existing overdue notice did not move the audited rows.** The rows were confirmed overdue and pending. Main's late notice reads them (`lateNoticeCore.ts`), but on the development agent `commitments.checkInReminder.dryRun` is true, so it sent nothing; whether that is the whole reason was not traced row by row.
- **Owner-machine of the Chief of Staff's existing rows.** The machine-local pass assumes an issuer's orders sit on the machine it records them from. the development agent's Chief of Staff has moved between machines; how its 5 December rows are stamped was not read.
- **Deadline-watch and User Intent Alignment code.** Neither is on main (watches: no implementation found; User Intent Alignment: PR 4220, open). The joins in "One deadline lane" are to their specs, and are re-checked when either lands.
- **The audit's own limits carry over.** It did not read about 1,100 sent-message files, other sessions' logs or the Local Verify journal, so the row counts are a floor.
- **Effort figures** are estimates, and the spec has not yet been through the constitution check or any reviewer.
