---
eli16-overview: docs/specs/project-momentum-registry-additions.eli16.md
tier: 2
title: "Project Momentum, step 1: priority register, milestone tree and wait records"
slug: project-momentum-registry-additions
status: converged (6 rounds, 2026-11-28)
author: echo (Project Momentum session)
owner-source: ["Telegram topic 141385 (Chief of Staff), message 150868, 2026-11-28 13:29 PT", "Document 2001475e comments on version 4: owner:c0caf039 (14:09 PT, wait polling), owner:7899854f (14:13 PT, no pilot), owner:dac96059 (14:16 PT, project as fallback judge)", "Telegram topic 150870 (Project Momentum), 14:32 PT: \"yes\", answering message 150922"]
parent-principle: "Close the Loop"
parent-standards: ["Structure > Willpower", "Close the Loop (Untracked = Abandoned)", "Judgment Within Floors"]
builds-on: ["PR 3678 (owner-set project priority, open, branch feat/project-quota-priority)", "PR 3620 (docs/specs/quota-pacing-project-priority.md, open)", "Chief of Staff Stall Prevention (held; docs/specs/chief-of-staff-stall-prevention.md in Echo's agent home, not on main)", "src/core/ChiefOfStaffStore.ts (project verdicts, check-events, restart park and breaker)", "src/core/ChiefOfStaffWaitCards.ts", "src/core/transcriptCheckpoints.ts"]
approved: true
approved-by: "echo (Project Momentum session), 2026-11-28 15:00 PT. The agent approves its own converged spec under Approval Only Where Required: it amends neither the constitution nor the protected list. The owner's direction is message 150868, his three comments on document 2001475e, and his yes at 14:32 PT in topic 150870."
review-convergence: "2026-11-28T22:56:41.315Z"
review-iterations: 6
review-completed-at: "2026-11-28T22:56:41.315Z"
review-report: "docs/specs/reports/project-momentum-registry-additions-convergence.md"
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 11
cheap-to-change-tags: 1
contested-then-cleared: 5
related-work-review-sha256: 955f0b00d8f906ca04aa3d0a8adb1c38d114ce812fbdd32f9956081781b67ad5
---

# Project Momentum, step 1: priority register, milestone tree and wait records

## Context

Each Instar project is a row on the Work page, bound to a conversation (`conversationKey`). It has done items, and the Chief of Staff records verdicts on it: moving, moving-under-existing-owner, stalled, drifting, waiting-on-user, claims-done, done-verified, unknown (`ChiefOfStaffStore`). The Chief of Staff also has a restart brake. Restarts without progress back off with a doubling gap, a project parks after `maxRestartsWithoutProgress`, and a weekly breaker can only be cleared by the owner (`foldProjectCheckState`). Echo also runs a local stopgap script, `project-wall-idle-check`, every 15 minutes. It wakes sessions that have gone idle.

Nothing records why a project is waiting, how far it is from its goal, or whether its waits are real. On 28 Nov the owner asked for a system that keeps every project moving at the fastest pace quota allows (message 150868). Fable 5.2 and GPT 6.2 Astra assessed that request, and their comparison is document 2001475e (now version 5). The owner's three comments on version 4 are part of this design (§4.2, §5.3, §9). The owner settled the remaining decision at 14:32 PT (F1, F11).

## Problem statement

The owner's rule, in his words (message 150868): "The ONLY reason a Project should slow down or pause should be either: a) they are being throttled by the token pacing project due to quota limits and their position on a priority register ... OR b) the Project has strong reasons to pause and wait based on external requirements". He also asked for "regular intelligent checks (external such as a sentinel and by the project session)", and he warned against "unintelligent scripts/processes".

The rule can't be checked today. There is no record of a project's goal broken into steps, of its waits and their evidence, or of where its priority came from. This step adds those records, and an intelligent check that runs inside the Instar server, so it keeps working when the Chief of Staff session stalls.

## Proposed design

### 1. Records and storage

All new records except `momentum-state` are immutable and event-keyed by `conversationKey` plus HLC. They are never replaced whole, so writers on different machines can't lose each other's records (the store merges whole records by highest HLC). They live in a new replicated journal kind, `project-momentum-record`. It is separate from `chief-of-staff-record` and has its own `multiMachine.stateSync.projectMomentum` switch in `STATE_SYNC_FEATURE_BY_KIND`, which is on whenever `projectMomentum.enabled` is on. Both config keys reach existing agents through `migrateConfig` and default to off.

| Type | Writer, stamped by the server from the route, never from the body | Content |
|---|---|---|
| `milestone-node` | project session | one revision of one node (§3) |
| `momentum-wait` | project session | one wait (§4) |
| `wait-judgment` | `judge`, or `project-session` only while a server-recorded outage is open (§5.3). The server sets `selfJudged` | one verdict on one wait |
| `done-judgment` | `judge`, or `project-session` under the same outage rule | one verdict on one node |
| `check-result` | `server`: the lease holder for read-only checks, and the origin machine's runner for command checks (§5.2). Never a session | one check run, bound to the node revision and the artifact tested |
| `stop-record` | `server` | one stop episode, with a count of the turn ends inside it (§6) |
| `priority-suggestion` | Chief of Staff | one suggestion (§2) |
| `priority-suggestion-verdict` | server, from the owner's authenticated card answer | the owner's yes or no on one suggestion |
| `momentum-override` | whichever arbiter the Numeric defaults table names for that value | one override of a numeric default, with its reason |
| `momentum-state` (agent-wide) | `server` on the lease holder | under the one agent-wide key `momentum:agent`: the judge outage state (so an outage survives a restart or a lease move) and any tripwire trip (so it holds until the maturation review clears it). Only `momentum-state` may use that key, with a strict body |
| `momentum-spend` | `server` on the lease holder | the cumulative spend for the day, written as 10-cent fenced blocks and settled per pass. A new holder seeds Momentum's `LlmQueue` component budgets from the latest record at start |
| `momentum-freshness` | `server` on the lease holder | proof that Momentum assessed an enrolled project; it counts only for the attempt path's lagging-fold test |
| `wake-intent` | `server` on the lease holder | one wake, with a stable id that survives lease handoffs (§5.3) |
| `momentum-state` | `server` on the lease holder | the compact current state per project. It is rebuilt at most once per project per wait-check pass, and only the paged parts that changed are rewritten. It is fenced on the lease epoch, with a watermark of the records it folds. A reader rejects one with a lower epoch. `/momentum` reads only this |

**Writes.** Records are written through a paced, durable outbox. The journal's rate bucket is one per kind and set globally (`DEFAULT_RATE_CAP`, capacity 100 and refill 50/s); per-store bounds declarations aren't read. So this step adds the kind with the default bucket and has the outbox pace itself to a budget of 50 writes and 10 a second, well inside that bucket. The outbox stays inside it, and orders its writes by project priority and then by record type, verdicts and wakes first. Each project keeps a minimum share, so low-priority projects aren't starved. Enrollment is staggered (§9). The outbox gets `rate-limited` back from `emit()` when a write is dropped. It keeps a per-project set of unconfirmed writes. While a project's set isn't empty, that project reads couldn't-check, never stalled. The set clears when a rebuild confirms the writes. The journal-wide `rateLimited` counter is never used for this. A cheap wait check writes a record only when its result changes, when it starts or ends a couldn't-check streak, or when a breaker trips or resets.

**Bounds.** Store and route validators enforce these.

- Fields are capped the way existing Chief of Staff fields are. A write over a cap is refused with the limit named, never silently truncated. The inline history of 5 judgments is for display only. The judge reads the full history within its budget, under §5.1's truncation rule.
- A tree's size is a byte budget, not a node count. `momentum-state` must fit under the 80 KB replicated line cap (`REPLICATED_RECORD_MAX_ENTRY_BYTES`). When a tree outgrows that, the state record pages into `momentum-state` parts, and the project session is asked to collapse finished or distant branches.
- `dependsOn` must point at nodes that exist. Cycles are rejected at write time. Because two machines can each accept half of a cycle, the lease holder also recomputes the merged graph after every fold. A cycle found then removes no edge. The nodes in the cycle are marked not runnable on every replica until a session repairs the cycle. Both projects' sessions are asked to fix it, and the project whose edge closed the cycle is asked first. The recompute runs only for projects whose `dependsOn` set changed in that fold.
- A cross-project dependency shows the other node's status only to people who can see both projects. Everyone else sees "depends on another project".

**Retention.** The kind uses `rotateKeep: 0`, the same as the Chief of Staff, Work Board and trust journals, so a live record is never deleted by rotation. Superseded `momentum-state` versions older than 24 hours are compacted at once, keeping the latest per project. Boot reads the latest state and folds forward from its watermark. Every other record type older than 30 days is compacted non-destructively: superseded node revisions, closed waits, judgments, check results, stop records, wake intents and overrides. The latest record per key is always kept live. Spend records for past days compact to one daily total. A summary row is written and replicated before the readers stop folding the records it replaces, and the full records stay in the archived journal files. Compaction is built and tested in this step. A reader rebuilding after a restart folds forward from the latest summary rows, so boot cost stays bounded by about 30 days of records. **Project lists.** The project list and the dashboard may reuse a local summary of closed archives, also after a restart. The reader still reads the current file, checks the recorded ranges and can rebuild the summary over several requests. A cut inside the current file is not always found, because the saved position does not move with every new record. The summary never replaces the original records for spending or settlement. **Backup.** The journal files use the same file mode as the existing replicated kinds. This machine's own `project-momentum-record` journal files go into `BackupManager`'s manifest, the same as the work-card precedent. Each machine backs up its own files. **Rollback.** With `projectMomentum.enabled` off, nothing reads or writes the kind, older readers ignore unknown types, and `GET /work/projects/momentum/enrolled` returns an explicit empty list. Open `wake-intent` records are inert while the flag is off. Turning it back on reconciles them against their receipts before any new wake goes out. An older peer that doesn't know the kind ignores it: `JournalSyncApplier` returns silently for a kind outside `JOURNAL_KINDS`, and the serving side returns an empty stream. Once that peer upgrades, it has no cursor for the kind, so it pulls the whole stream from the start.

### 2. Priority register

PR 3678 adds an owner-set High / Normal / Low per project, stored as a replicated Chief of Staff record. It is set through `POST /work/projects/:key/priority`, which accepts only a verified dashboard operator session (`ownerProof`). The record holds `confirmedBy: 'owner'` and `confirmedAt`. The PR is open, and its own hold blocks deployment "until the owner-write endpoint fails closed without authenticated app approval". Token Pacing's use of it is specified in PR 3620. This step **reads** that priority and adds nothing to its write path:

- **Who sets it.** The owner only, through PR 3678's control. This step adds no way for agents or messages to set a priority.
- **Source.** The register shows each project's level and its `confirmedAt` time. A project PR 3678 hasn't rated shows "Normal (not set)". Linking each level to a source action record, and setting priority by message, both need a new owner-confirm flow with its own authority review. That is a tracked follow-on (§11), owned by Token Pacing, which authored PR 3678.
- **Suggestions.** Once a day, during its daily purpose review, the Chief of Staff assesses priorities across all projects. It writes one `priority-suggestion` record per proposed change, and sends the owner **one summary card per assessment**, never one per project, and no card on a day with nothing to suggest. A suggestion never becomes the priority by itself. A refused suggestion isn't proposed again unless the Chief of Staff records the new evidence.
- **Dependency.** If PR 3678 hasn't merged, the register shows "priority not available yet" and the suggestion cards still work. Nothing in this step waits on PR 3678.

As built (S8):
- **The register** is `GET /work/projects/momentum/priorities` (bearer). It lists each project the Chief of Staff has bound, with the owner-set priority from PR 3678's `project-priority` records, read by `ChiefOfStaffLoop.priorityRegister()` with the same validation PR 3678's own fold applies. Each project also shows its latest purpose-review rating (§2a). Before PR 3678 merges, this build's Chief of Staff store doesn't carry that record type, so every row reads "priority not available yet". Once it has merged, an unrated project reads "Normal (not set)". An unreadable register answers 503, never "not set".
- **The daily assessment** runs on the lease holder, once per local day. It runs from 09:00 local time once that day's purpose review folder exists (or yesterday's, for a review that ran past midnight, if no assessment used it yet) and no result in it has changed for 45 minutes (the review is written file by file). Each review folder feeds one assessment. An agent with no review configured runs it at 09:00 local time. It is one model call under its own component (`momentum-priority`: at most 6 a day and 50 cents, counted apart from the judge's calls, inside the Momentum queue's daily cap). The call covers the bound projects' titles (fenced as data), their current priorities, and verified reasons for a change. A reason requires confirmation of all root goals or two active projects with current, judged waits for the same subscription capacity. The account identifier stays private. With no reason there is no call. A refused or failed call is retried, up to four tries a day. An answer that isn't exact JSON naming known projects and valid levels is couldn't-check; either way that day gets no card. The lease is checked again after the call.
- **Floors.** A suggestion that changes nothing, repeats one already made today, or repeats a change still waiting for the owner's answer on an earlier card that's open, is dropped. A refused change returns only when the evidence behind it differs from the evidence it was refused on. The fingerprint uses the completed roots and their acceptance hashes, or the project and the shared subscription category. Filing a wait again, changing its date, adding another waiting project or changing their order cannot reverse a refusal. Each kept suggestion is a numbered `priority-suggestion` record, written before the card exists. There is ONE Work Board server card per assessment (id `wc_` plus a hash of the date), with one question to the owner, and none on a day with nothing to suggest. The service verifies the evidence again before saving and before opening the card, including retries. If any reason no longer applies, it withholds the whole card to preserve the numbering. If the card can't open, the next pass finishes it from the saved suggestions without asking the model again. The day's `priority-assessment` marker is written only once the card is open with its question (or the day had nothing to suggest), so each day is assessed once.
- **A known limit.** If a peer's journal stream hasn't arrived during a lease move, two machines could each write a day's suggestions under one card; the union's documented replication limit covers it, and the owner's answer is still recorded against the card's numbered list.
- **The verdict.** The owner answers on the card with numbers ("1, 3", following the recorded order the card lists), "all" or "none". Approve means all yes and closing means all no, but an answer wins over a tap. The answer is parsed strictly; anything else asks again, never once the card is closed. Each suggestion gets one `priority-suggestion-verdict` record. A yes never sets a priority: the card says so, and the owner sets it with PR 3678's control.

### 2a. Daily purpose review (reused, not rebuilt)

The held stall-prevention plan (CMT-2385) included a daily purpose review of each project against the owner's own words. This design relies on that review and does not build a second one. Echo's Project Alignment session already runs it every evening at 21:00 PT. It quotes the owner's words and the approved plan, then writes one result file per project: a rating (on-goal, drifting, stalled, unconfirmed, blocked, paused, finished, merged or closed), a verdict, the shipped work, the next deliverable and its date, and side quests. The review stays Project Alignment's. Momentum reads its output as evidence only:

- **Reader.** `MomentumPurposeReview` reads the newest dated review folder under `projectMomentum.purposeReview.dir` (Echo: `.instar/state/handoffs/project-alignment/`). It takes each project's result file and maps it to a conversation by the topic id in its quoted owner words. A missing, unreadable or older-than-36-hours review is "no purpose review", never a verdict.
- **Daily priority suggestions (§2)** use the review for timing. A stall, drift, missed date or wait on its own cannot justify a priority change. The card gives the verified reason for each proposed change.
- **The register** shows each project's latest review rating and date next to its priority.
- **Nothing else changes.** The review never sets a priority, wakes a session, or decides a node or a wait. Its "next deliverable" isn't a Momentum node; the project session records its own tree.
- **Agents without a purpose review** use the same evidence checks from 09:00 local time. Replies to existing cards are processed throughout the day.

Builder and date: the reader, the suggestion trigger and the register column are built in slice S8 (Project Momentum session, 29 Nov 2026). Building the review itself into Instar for every agent (Justin, 26 Nov: Project Alignment is "a fundamental role that all Instar agents" should have) is Project Momentum's slice S11. It starts from Project Alignment's converged design (the "Purpose alignment" section kept at `.instar/state/handoffs/project-alignment/project-alignment-builtin-section-20261128.md`: purpose records from the owner's verbatim words, byte-for-byte quote checks, daily verdicts on what shipped, dated deliverables as watches, correcting briefs, an accuracy trend) and reuses the same registry, progress evidence, journal and outbox, with no second scheduler. It is tracked as CMT-2422 (see §11). <!-- tracked: CMT-2422 --> Until S11 lands, Project Alignment keeps running Echo's version (topic 149855), and the reader above reads it.

  > **CMT-2422** — "Promote Project Alignment's daily purpose review (owner-words quotes, rating, verdict, next deliverable per project, written each evening) from an Echo-only prototype into Instar for every agent, with the result-file shape Project Momentum's MomentumPurposeReview already reads (spec §2a). Owner: Project Alignment (topic 149855). Momentum (S8) reads the review; this item makes the review itself fun"

### 3. Milestone tree

#### 3.1 Shape

```
MilestoneNode {
  id, parentId | null, title,
  result,            // what exists when it's done, in plain words
  check,             // typed check (§5.2) that proves the result
  checkAccepted?,    // judge's acceptance of the check as proof, set when the node first goes active
  target, forecast,  // aggressive target; honest forecast (date-time or range, plus what it depends on)
  status: planned | active | done | dropped,  // `done` and `checkAccepted` are derived, never written by a session
  doneEvidence?, confidence: low | medium | high,
  dependsOn[],       // node ids in this tree, cross-project node ids, or wait ids
  doneItemId?        // the project's done item this node maps to, if any
  isFix?             // true when the node fixes a known failure; its check must reproduce the failure, then show it gone
}
```

The root is the project's end goal. Nodes that map to done items carry `doneItemId`. Every fold compares a node's status with its done item's status, so a disagreement is recorded rather than hidden. `status: done` and `checkAccepted` are derived when the state is folded: `done` from a `done-judgment`, from a self-judged done under §5.3, or from the owner-confirm path, and `checkAccepted` from the judge's acceptance record. A node revision from a session that sets either field is refused. A node mapped to an `owner-confirms` done item can be completed only through the existing owner-confirm path. Neither the judge nor the project can mark it done.

#### 3.2 Filling the tree in

The default near-term step is about 2 hours. In the owner's words: "down to the granularity of the order of 2 hours". The session can size a step around its first checkable result instead. How far ahead to plan in detail is the session's judgment. Distant goals stay coarse.

At each turn end (§6), the server compares the turn's activity with the active nodes. If they no longer match, it records "tree stale" and asks the session once to revise the tree. The daily purpose review compares the tree with the project's purpose and its done items. A mismatch means no done claim on the affected nodes is judged until it's reconciled.

#### 3.3 Target and forecast

Each node carries both an aggressive target and an honest forecast. A forecast is a floor, never a pace. When a node finishes, its estimate and actual time are recorded. If its history shows a wait or a gap, the judge writes a delay review covering whether each one was avoidable. The target never falls earlier than the time the session states it needs to produce and verify the result.

#### 3.4 First real example

Easy Setup's tree (Telegram topic 143810, message 150886) is the first import fixture.

### 4. Wait records

#### 4.1 The record

| Field | Meaning |
|---|---|
| `objective` | what the held nodes are trying to produce |
| `accountableParty` | who has to act: the owner, a named outside party, another project, a shared resource, or Token Pacing. A wait whose accountable party is the owner feeds the owner-wait cards (§4.3). |
| `reason` | quota-throttle, external, internal-turn, or other-evidenced. The writer proposes the category, and the judge corrects it if it's wrong. Whether the wait is real is judged on the evidence, not the label. For each held node, the judge decides whether that node needs the outstanding result now. A wait is real only for the nodes that do, and only while its evidence shows they are still blocked. A merged PR no longer blocks on its merge, whatever category it fits. It still blocks a node whose result needs the change deployed, until the deploy evidence shows it. The other nodes go back to runnable. |
| `holds` | the node ids this wait holds. By default the project keeps working on everything else. |
| `evidence` | typed references only, from a closed list: `pr`, `ci-run`, `queue-booking`, `test-slot`, `message-ref`, `quota-reading`, `commitment`. Adding a type takes a reviewed change. Each reference is resolved by an existing server reader. A `message-ref` resolves only if the project's conversation audience may read that message; otherwise it returns couldn't-check. A free-form `note` is shown to people but never fetched. Reference formats: `pr` is a PR number; `ci-run` is a run id; `queue-booking` and `test-slot` are `<pr>@<headSha>`, the Local Verify queue entry (Instar has no separate booking object); `quota-reading` is a subscription account id; `commitment` is `CMT-<n>`; `message-ref` is `telegram:<topic>/<messageId>` and is read only inside the project's own topic, the one audience the server can check for a project. A wait with no typed evidence is never judged not-real for that reason alone. It is marked "unverifiable" and given a short `recheckAt`, and it is logged as a candidate for a new evidence type through a reviewed change. |
| `reviewDeadline` / `recheckAt` | `reviewDeadline` is proposed by the writer. Each judgment sets the next `recheckAt`. |

Writes to the tree or to wait records never count as progress (§6). A wait the judge hasn't judged yet covers its nodes only until the judge's first look, which is due by the next wait-check pass. If that first look returns couldn't-check, the held nodes show `unjudged`. That reads like `unknown`, never like `all-held`, until a look succeeds. A node can have any number of waits. Each new one gets its first look in the next pass. A wait filed again after a not-real verdict, with the same evidence and the same held nodes, covers nothing until it is judged. Within one pass, each project's first looks are charged to that project's share of the judge reserve. Unjudged waits beyond that share stay uncovering until the next pass.

#### 4.2 Frequent cheap checks of every wait

The owner's comment (owner:c0caf039): "Polling is cheap and can be done with a VERY efficient model like gpt luna or JEV and should be done VERY frequently. ... This should be a global standard applied to all waiting."

A server-side wait-check service runs inside the Instar server on the Chief of Staff lease holder. It doesn't depend on any session.

- **Grouping.** Checks are grouped by evidence source. One read per source per pass covers every wait that depends on it.
- **Deterministic first.** Typed references with a machine-readable state are read directly, with no model call: a PR's state, a CI run, a queue booking, a test slot, a quota reading. A quota-throttle wait clears deterministically, with no judge call, when an authoritative quota read shows that the account named in its evidence has room again. Instar has no quota reset event and no per-project quota yet (that is step 2), so the reading is the account's own `lastQuota`, and a reading older than 30 minutes is couldn't-check, with the account's next reset as its retry time. The clearance is recorded with the reading that justified it. The node runs again only if no other wait still holds it. That costs nothing, so a project whose quota share is exhausted can still detect recovery.
- **Small model second.** Only a `message-ref`, or evidence without a parseable state, goes to a small fast model: GPT Luna, the Codex `fast` tier, through the existing intelligence routing with its own component name. (Jev is reached over a separate HTTP service; Luna was chosen because it already rides the metered queue and routing.) That model is asked one question: has this changed? Evidence text is wrapped as untrusted data.
- **Escalation.** The full judge (§5) runs only when a check sees a change, when a new wait needs its first look, or when a `recheckAt` comes due. Spend is reserved in fenced blocks of 10 cents. A block is written before the calls that use it, calls wait until it is durable on the journal, and it is settled when it runs out or at the end of the pass. In the outbox, reservations go ahead of verdicts. A new lease holder counts open reservations as spent. It doesn't spend until it has read the previous holder's spend stream in full, through a complete-read gate this step builds for the new kind (the same pattern as `peerStreamsReadComplete` for the Chief of Staff journal). The bound holds per holder: a block written on a holder that crashed before it replicated can't be seen, so each crashed holder can lose at most one 10-cent block. Momentum has its own `LlmQueue` instance with two metered component budgets, `momentum-wait-check` and `momentum-judge`. It never shares the PromiseBeacon/PresenceProxy queue, whose spend cap a busy caller has used up before (CMT-1131). The daily budget lives under `projectMomentum.llm.maxDailyCents` (default 300) and reaches existing agents through `migrateConfig`. `momentum-judge` keeps a reserved share (default 40%). First looks at new waits come out of that reserve first. When no first looks are queued, the scheduler may lend unspent reserve to small-model checks, but never below enough for one first look per enrolled project, and it takes the reserve back as soon as a first look is queued. Each entry point has a per-call cost ceiling: 3 cents for wait-judgment and 5 cents for done-judgment, both starting values. At enrollment, the server checks that the first-look floor fits inside the reserve. If it doesn't, the Chief of Staff gets one budget-sizing note, and the floor is never silently undercut. Spent-so-far is kept as a replicated counter record on the lease holder, so neither a restart nor a handoff resets it. A new holder starts from the latest counter. When a component budget runs out, its calls return couldn't-check (component budget).
- **Owner pause.** A project the owner has paused (`ownerPause` in `ChiefOfStaffLoop`) gets no wait checks, no stop-records, no tree-stale asks and no wakes until it's unpaused.
- **Frequency.** Set per source from how fast it can change. The default is every 3 minutes. A longer gap needs a reason recorded on the wait.
- **Brakes.**
  - A source whose read fails backs off, doubling from 3 minutes. The gap never exceeds 30 minutes, the wait's `recheckAt`, or the moment the source's own health signal recovers, whichever comes first. The exception is a source that states its own retry time, such as a rate-limit reset. That time is a hard minimum, because the limit is external, and `recheckAt` can't shorten it.
  - After 10 failures in a row on the same source, a breaker stops reads of that source. Reads resume on the source's own health signal, or with one probe read when the wait's `recheckAt` comes due. If the probe fails, the breaker re-trips immediately and the wait shows "not rechecked (source down)". While a source's breaker is tripped, or before its stated retry time, a due `recheckAt` never calls the judge. The judge runs again only once the source's evidence resolves. A couldn't-check judgment can't set `recheckAt` sooner than the source's current backoff gap.
  - The Chief of Staff gets one note when a source's breaker first trips during an outage, not a note on every re-trip, until the source recovers.
  - The scheduler sets each pass's size and the small-model interval per source from the measured cost per check and what is left of the `momentum-wait-check` budget. As the budget shrinks, intervals stretch, so the budget lasts the whole day.
  - If the budget still runs out, deterministic reads continue. Small-model checks return couldn't-check (daily spend cap). Those results don't count toward any project's couldn't-check streak, and the agent gets one note a day, not one per project.
- **Scope.** The service has a registration interface that other wait kinds can use: commitments, held replies, test bookings, autonomous-run waits. Moving each of them over is a tracked follow-on (§11).

#### 4.3 States

Momentum doesn't add a separate set of project states. It adds a wait facet to the existing Chief of Staff verdicts:

- A project whose runnable nodes are all held by waits judged real is `moving` with `waitFacet: all-held`.
- One with a runnable node, no progress and no covering wait gets the verdict the existing check would give: `stalled`, or `drifting` if output continues off the tree's active nodes.
- A wait whose accountable party is the owner reaches `ChiefOfStaffWaitCards`, the existing owner-wait cards, only after the judge's verdict says it's real, and only after the judge has confirmed the owner really is the one who has to act. Before confirming that, the judge checks the access, the vaulted credentials and the browser profiles the agent already holds, so agent-fixable work never becomes an owner card. A self-judged verdict during an outage never creates an owner card. The wait never creates a second card.
- **Runnable** means a node that is planned or active, not done or dropped, with every `dependsOn` satisfied. A cross-project dependency, or an edge to a wait, counts as a wait on the other node's status. It gets the same first look and the same per-node "needed now?" disposition as any other wait. If a project's root is unfinished and it has no runnable node and no covering wait, the judge looks at it as if it were a wait. Dropping a node needs a judge verdict.
- From the first couldn't-check on a wait, its held nodes show "last verified at T", so an old "real" verdict never looks current. A wait left unchecked for budget reasons past its `recheckAt` shows "not rechecked (budget)".
- After 3 couldn't-check results in a row on a wait (budget results excluded), only the nodes that wait holds show `unknown`, and the Chief of Staff gets one note. The project's verdict is still worked out from its other runnable nodes.

### 5. The judge

#### 5.1 New judgment entry points

The existing autonomous completion evaluator (`/autonomous/evaluate-completion`) takes a condition string and a transcript tail, is tied to armed autonomous runs, and returns `met: true | false`. On an error it returns false. It can't be reused unchanged, because an outage would read as "not real" and wrongly end waits. This step adds two judgment entry points that use the same independent-model pattern:

- **wait-judgment**. Input: the wait record, its evidence as resolved by the server (wrapped as untrusted data), the project's active nodes, and the evidence snapshot from the previous look with what has changed since. The previous verdicts and their reasons are withheld, so the judge isn't anchored on its own earlier answers. Every field the project wrote (`objective`, `reason`, `note`, `result`, `check`, `doneEvidence`) and every transcript excerpt is wrapped as untrusted data, the same as the evidence. Output: a disposition for each held node (blocks, doesn't block, or couldn't-check), plus a reason, the confirmed category and the next `recheckAt`. Each disposition is stored. A node is released only once its other waits have also been evaluated. The wait ends when it blocks none of its nodes.
- **done-judgment**. Input: the node's `result`, its accepted `check`, the `check-result` record bound to this node revision and the artifact tested, `doneEvidence` and the node history. Output: done, not-done or couldn't-check, plus a reason and a delay review.

Any model error, timeout or unparseable answer becomes couldn't-check, never a negative verdict. When input was cut to fit (a transcript excerpt, a capped history), the judge is told so in the prompt: what was cut, and from which end. It must return couldn't-check if the missing part could decide the verdict, and every truncation is recorded on the judgment. Both entry points go through `LlmQueue` and record judgment provenance, and the LLM-decision quality meter and benchmark coverage include them. The generated reason is kept only for the source's audience. Everyone else, and bearer callers, see a neutral line that the server renders from fixed status fields: category, disposition, `recheckAt` and evidence type. It is never model prose.

#### 5.2 Typed checks

A node's `check` has one of these types:

- `pr-merged`, `ci-green` and `doc-published` are read-only checks, and the lease holder's server runs them itself.
- A `doc-published` spec is the document UUID, optionally followed by `#` and a positive minimum version number. A bare UUID accepts any complete version. Only a document readable in this exact conversation counts. The judge still has to accept the check and rule on completion. The Project Metrics service must be running and able to report which steps have measured targets. If the list is unavailable, the judge records `measured-steps-unknown` and leaves the step open. A measured step needs `metric-reached` even if a page reports its result. If a target appears only in the wording of the step, the independent judge must identify that requirement during acceptance and completion. The server checks readability and the minimum version again before and after judgment, so publishing a newer version does not invalidate proof of publication.
- `metric-reached` is read-only too. Its spec is `<metricId>#<definitionHash>`, and the lease holder compares the newest reading the server itself took with the value the project's metrics file holds for this node. It passes only with an unchanged definition, a fresh reading with enough cases at or past the value, and every counter-number fresh and green. A number still on its way writes nothing. Anything that can't be told is couldn't-check, tried again once per newer reading. The number is read again right before the judge's done is written. A node with this type is accepted only while every pool machine advertises `projectMomentumMetricCheck`. A check changed and later changed back restores the ruling made for it, with its date, because rulings belong to the acceptance hash.
- `owner-confirms` goes through the existing owner-confirm path.
- `command` checks run on the machine where the node record was written. That machine's server runs the command itself, using its own local copy of the node record and never a copy received from a peer. It runs it in the project's working directory, within the existing real-check limits: a bounded timeout, the credential scrubber on output, destructive commands refused, and a breaker. It writes the exit code and a hash of the artifact tested as a server-only `check-result`. No session can post a command result, and the session's own word that a check passed never counts. Instar has no such runner for ordinary project sessions today: the stop-hook `verification_command` gate exists only for armed autonomous runs. So this runner is new and is built in this step. The lease holder schedules each command check, and the origin machine runs it, when the project session asks and at the node's `recheckAt`. At most one run is in flight per node revision, and repeat requests join the run already pending. Each machine runs command checks within the host's test-runner semaphore. Commands holding a test slot run one at a time, and the scheduler sets concurrency for light commands from measured load. A node's command check runs at most every 30 minutes, and a shorter interval needs a recorded reason. A heavy command, such as a test suite, books its slot through the existing test-slot booking, and every command check goes through the host's test-runner concurrency limit (`hostTestRunnerSemaphore`). A test command whose file list comes out empty is refused, because an empty list runs the whole suite. A request the limits refuse is recorded as couldn't-check. A check that is only waiting in the queue doesn't count toward the couldn't-check streak. Instar today can't run a shell command inside a live session's sandbox; the only sandbox control is the `sandboxMode` launch option for a fresh `codex exec`. So this step builds a sandbox wrapper for command checks. A check for a Codex-bound project runs in a fresh `codex sandbox` (macOS seatbelt) with the session's `workspace-write` policy. Every check runs in the sandbox, whatever the session's framework (see As built, below): the server runner works unattended and outside the session's own hooks, so it doesn't borrow the session's rights. Both kinds run under a refused-paths floor: writes outside the project's working tree and reads of the agent's secret and config files are refused. For the environment, the runner keeps only an allowlist of variable names captured at binding, on the origin machine, with file mode 0600. That list is never replicated or backed up, and the values are read at run time. It never uses the server's own environment. If no session is bound and live, the check is couldn't-check. A failure that looks like an expired credential is also recorded as couldn't-check (environment), not as a failed check. When it fires, the runner checks that its machine still owns the conversation, the same check wakes use through `MeshRpc`. If it doesn't, the run is couldn't-check. The tested artifact is the one the accepted check names. Accepting a check as proof doesn't authorize running it anywhere else. If the conversation moves to another machine, the next node revision, written by the session now bound to it, moves the check to that machine. Acceptance carries over, because the hash hasn't changed.

As built (S5), stricter than the paragraph above:
- **An allowlist, not a denylist.** A `command` check's `spec` is a JSON argument array naming one of four tools, each in an exact shape:
  - `vitest run <test files>`;
  - `jest <test files>`;
  - `tsc --noEmit [-p <path>]`;
  - `eslint <paths>`.
  A short list of flags is allowed per tool, and everything else is refused: no shells, no package scripts, no `npx` flags. The tool runs from the project's own `node_modules/.bin`, never fetched from the network. Every named path is checked against its real path inside the tree and away from the agent's secret and config files.
- **Proof that tests ran.** A test run gets a JSON reporter, and a pass needs a reported test count above zero with no failures. Exit 0 with no tests run is couldn't-check.
- **Every check is sandboxed**, whatever the session's framework. The server runner works unattended and outside the session's own hooks, so the Claude-unsandboxed rule above is replaced. No sandbox means couldn't-check.
- **Refused workspaces.** A working directory that is or contains the agent home is refused, because the sandbox's workspace read would expose its secrets.
- **Who schedules.** The origin machine schedules its own command checks from the replicated records. It runs one once the judge has accepted the check, again when the project session asks (`POST /work/projects/:key/momentum/checks`, for a node in its own tree), and at most every 30 minutes per node. A durable `started` record is written before each run, so the floor survives a restart. The lease holder runs the read-only checks.
- **Couldn't-check backs off**, from 30 minutes doubling to a day. A check type with no reader is recorded once per node revision.
- **The environment allowlist** is set by the project session (`POST /work/projects/:key/momentum/env-allowlist`, names only). It is stored with mode 0600 on the origin machine, in a file named by a hash of the conversation key.
- **App conversations** have no bound working tree yet, so their command checks are couldn't-check.

A done verdict never rests on a model reading alone.

When a node first goes active, the judge decides whether its check proves its result. It records `checkAccepted` together with a hash of the node's `result`, `check` and `doneItemId`, plus `isFix` when it is set. Any later revision that changes that hash clears the acceptance. A `check-result` counts only when it is bound to the same hash and names the artifact it tested. For a fix, the check is accepted only if it reproduces the original failure and then shows it's gone.

#### 5.3 Acting from the start, and the project as fallback judge

There is no shadow period on Echo, per the owner's comment (owner:7899854f, §9). Once the replay passes (§10), verdicts act on every Echo project:

- **A wait judged not-real ends.** If that leaves a node runnable (no other wait holds it, and the project isn't owner-paused), the project is woken through the existing Chief of Staff attempt path (`restart-inject` / `redirect`). The existing park and weekly breaker apply in full. A parked project isn't woken. It goes to the Chief of Staff.
- **A stall is woken.** When a due next assessment (§6) finds a runnable node with no covering wait and no linked progress since the previous turn end, the server mints a `wake-intent` straight away. It goes through the same Chief of Staff attempt path, park and weekly breaker. That path refuses a wake in three ways: `lagging-fold` when the newest check-event is older than 30 minutes, `next-action-not-allowed` while the restart backoff runs (24 hours doubling by default), and `operator-lease-expired` when the owner hasn't checked in for 72 hours (`ChiefOfStaffActionProtocol`). This step deals with each one:

  - **Fresh fold.** Momentum writes a separate `momentum-freshness` record at each assessment, never a Chief of Staff check-event. A check-event every few minutes would stop the Chief of Staff's own checks coming due (`planDue` takes `nextCheckAt` from the newest one), and it would overwrite the baseline `detectProgress` uses. This step changes the protocol's lagging-fold test so that, for an enrolled project, a fresh `momentum-freshness` record also counts as fresh. Nothing else in the fold reads it.
  - **Backoff.** The existing restart backoff, park and weekly breaker stay as they are: the project's cadence, at least 1 hour, doubled per attempt without progress, and parked after 3 attempts. This step adds no Momentum-specific backoff. A faster first wake would undercut the existing floor, and with the repeat wake after a lost attempt it would park a project within minutes. Momentum's speed comes from noticing a stall within one pass and sending the first wake straight away, not from a shorter backoff. Progress resets the backoff as the Chief of Staff defines progress today. S10 adds one rule inside the Chief of Staff's own fold, beside this backoff: the progress-chained continuation, with its own daily cap (docs/specs/project-momentum-s10-continuation.md §7).
  - **Owner lease.** `operator-lease-expired` is kept as a deliberate brake. The project shows "wake held: owner check-in lapsed", and the Chief of Staff gets one note.

  The replay tests all three refusals. The judge writes the wake brief. Waking is the default. The judge may decline a wake only with a recorded reason, such as a background run the session started itself. For an S10 binding, the trigger is the turn end itself: every turn end that leaves a runnable uncovered node opens an episode and runs the wake pass at once, whether or not the turn made progress (docs/specs/project-momentum-s10-continuation.md §5).
- **A wake is checked back on.** Every wake writes a durable check-back assessment one wait-check interval later. If no turn has started by then, the check-back asks the owning machine's `settle()` to mark the attempt lost (only `settle()` writes `lost`), and the project is woken again within the brakes. For a Codex session, the check-back also confirms the brief was submitted from the composer. For an S10 binding, the check-back reads a receipt from the session's own turn record and the owning machine's reservation instead of comparing turn-end times, and a backed receipt settles the wake at once (docs/specs/project-momentum-s10-continuation.md §4.1).
- **A node judged done is marked done.**
- **Wake authority switches once per project, at once.** When a project is enrolled, the stopgap stops waking it and only observes it. The stopgap reads the enrolled list from `GET /work/projects/momentum/enrolled`, a bearer-readable route registered before the `:key` routes, as is `/work/projects/momentum/coverage`. If the stopgap can't read that list, it keeps using its last-known list. It goes back to waking enrolled projects whenever the Momentum lease heartbeat has been missing for 30 minutes, whatever the enrolled list says. That covers a lease holder that is on an older version or has the flag off. Whenever the server is reachable, a stopgap wake is sent through the same `wake-intent` route as Momentum's, so both paths claim the same durable stop episode before they dispatch. The receiver then accepts at most one wake per episode. With the flag off, the route returns an empty list. The stopgap change that makes it observe enrolled projects is part of this build. A healthy heartbeat doesn't prove the wait-check scheduler is running, so the stopgap also reads `GET /work/projects/momentum/coverage`. That route returns the lease heartbeat age and how long the next durable assessment is overdue, both worked out on the server in milliseconds, so the machines' clocks never need to agree. The stopgap reads those values, so a worker that freezes straight after an empty pass shows up as overdue once that deadline passes. If an assessment is overdue by more than four intervals while the lease is healthy, the stopgap reports stale coverage to the Chief of Staff and asks for a wake of the affected projects. The server delivers that wake (§7, `staleIdle`), because a project whose last look was not a stall would otherwise be refused while nobody looks again. It lives in Echo's agent home (`.instar/scripts/project-wall-idle-check.py`), not in the instar repo, so it is on the §11 completion list. Only when the flag is off does the stopgap wake directly. While Momentum is on, an answer it can't use (a 503, an unknown turn state, a refusal) means it sends nothing and reports what it couldn't confirm. A direct wake logged by an older version of the stopgap is still posted. The wake message carries the key. This step adds inbox deduplication: the session-message intake drops a second wake carrying the same key. A direct wake carries the shared episode key, which both sides can compute: the `conversationKey` plus the start time of the idle stretch as the stopgap sees it (its own `since` value), and the server's stop episode stores the same idle-start time it observed. The server matches a stopgap key to its episode when the two start times fall within one wait-check interval of each other. Direct wakes happen only when the flag is off. The stopgap needs the server to send any wake at all, so a local server that is down is outside its reach. Once the route answers again, the stopgap posts each logged direct wake to it, marked "already woken" with its episode key. The server closes any open `wake-intent` with the same key instead of sending it. The stopgap's log is a machine-local working file. The record that counts is the server's own record of those posts. If a wake request arrives for a project with no open episode, the server opens one only when the stall rule holds: the session has no live turn, and nothing linked has progressed since its last turn end. Otherwise it refuses the request.
- **Exactly one wake.** Each wake is a `wake-intent` record with a stable id, and that id survives a lease handoff. Wakes go through the existing Chief of Staff attempt path. That path sends the action to the machine that owns the conversation, and that machine re-checks ownership when the wake fires (`MeshRpc`). Each assessment is bound to the turn end that scheduled it. When the wake is accepted, the receiving side checks again that the project still has runnable work, hasn't been owner-paused since, and has no turn running now. A wake for a session whose new turn has started is dropped. It deduplicates by wake id, so a retry after a lost acknowledgement doesn't wake the session twice. A new lease holder reconciles open wake intents against their receipts before it sends anything new. For an S10 binding, every automated nudge goes through one reservation on the machine that runs the session, and a receipt proves which turn consumed it (docs/specs/project-momentum-s10-continuation.md §4).

The owner's comment (owner:dac96059): "Projects should be able to be their own fallback judge when the 'judge' is unreachable." So the project acts as its own judge, but only while there is an open, server-recorded outage. An outage is recorded by a new Momentum outage recorder. It opens after 3 consecutive judge calls fail with a transport error or a timeout, whatever the number of projects, and it closes on the first answered call. While it's open, the recorder probes the judge every 5 minutes. If budget refusals block the probes, the outage stays open but frozen: no new self-judged dones are allowed until a probe can run. After 4 hours, self-judged dones stop entirely and self-judged keeps can no longer be renewed. The held nodes show `unjudged`, and the Chief of Staff gets one note. `LlmQueue` re-throws provider errors and doesn't record them, which is why the recorder is new and is built and tested in this step. Admission refusals (the spend cap, a lane reserve, a component budget), a couldn't-check on a single wait, and an answer the judge couldn't parse are never an outage. An admission refusal makes the call couldn't-check. The project session can't claim one on its own, and the server refuses a judgment posted through a project-session route unless an outage covers it. In that case:

- The project may judge its own waits, keeping a wait or ending it. The server marks these verdicts self-judged. A self-judged keep lasts no longer than the wait's previous `recheckAt`. For a wait that has never been judged, it lasts one wait-check interval.
- It may mark a node done only if:
  - the node's check was accepted by the judge before the outage,
  - a server-written `check-result` shows the check passed (for a `command` check, that's the origin machine's runner, never the session), and
  - the node isn't the root and isn't mapped to an `owner-confirms` done item.
- A self-judged done is provisional. It doesn't count toward the root and doesn't unblock nodes in other projects until the judge reviews it.
- If the project can't prove a node is done, the node stays open.
- When the judge is reachable again, it reviews every self-judged verdict. If it reopens a node, everything that depends on that node is flagged for a recheck. Every disagreement is recorded as a graded decision.

#### 5.4 Baselines and measurement

- **Wake decisions** are compared with the stopgap's decisions on paired cases.
- **Wait verdicts** are scored against independently labeled blocking evidence, and against what actually happened when each wait ended.
- **Done verdicts** are compared with a fixed default: not done until the check passes and the existing done-verified path confirms. They are also compared with whether the result held up when an independent review looked later.
- **Self-judged verdicts** are compared with the judge's later review of them.
- **Hours lost to avoidable waiting** are compared with the stopgap's record from before the switch.
- **Owner burden:** owner cards per day, how many are accepted or declined, and how many later turned out to be agent-fixable.
- **Detection lag:** hours from a real wait clearing to the check noticing.

### 6. Capture at every turn end

When a bound project session ends a turn, the server reads its turn-end event. On Claude Code that is the native Stop hook. On Codex it is the `response_item` turn-terminal record in the rollout. For engines that have neither, it is the session manager's completion detection.

**Progress** for a node means a trusted output linked to that node or to its check's evidence, and authored or pushed by the project's bound session or landed on the project's bound branch: a commit or PR the node record names, a change in that PR's state, a CI or test result for it, or a revision to the document it names. A check-event with `progressSeen` counts as progress for a node only when the output it saw is one of that node's named artifacts. Otherwise it counts as project activity. Output that isn't linked to any node counts as project activity, not as node progress. Momentum's own scheduled check runs never count as progress. A test or check result counts only when it differs from the last one for the same artifact revision, and it keeps the time it first appeared. When it continues while active nodes stall, the verdict is `drifting`. If the progress sources can't be read, the answer is couldn't check, not stalled.

Every turn end that leaves an unfinished runnable node with no live wait covering it gets a durable next assessment in the wait-check schedule, whether the turn made progress or not. So a project that commits, stops and never takes another turn still gets looked at. Turn-end events are consumed through a durable cursor. The cursor advances only after the next assessment has been written, so if the server stops right after the hook returns, it picks the event up again on restart. The capture runs asynchronously, after the hook has returned, so it adds nothing to Stop-hook latency. If a runnable node had no progress since the session's previous turn end, and no wait covers it, the server opens or extends a `stop-record`. There is one record per stop episode, with a count of the turn ends inside it. Extending the episode writes a new revision of that record, the latest per key, and superseded revisions compact after 24 hours. The record holds:

- A scrubbed excerpt: the session's last message plus up to 8 KB of the turn's tail, passed through the durable secret scrubber (`durableSecretScrub`). The 8 KB size is chosen so that one stop-record, with its other fields, stays well under the 80 KB replicated line cap, and so that ten excerpts fit in a single judge prompt. If the scrubber fails, the excerpt isn't written.
- A reference to the full turn in the existing `session-transcript-checkpoint` replication. That replication already chunks, hashes and redacts, and checks audience at read time.

Full transcripts are never copied into momentum records.

The judge reads the full turn only through the server, within the transcript's own audience rules, and with a budget of 20 checkpoint chunks per judgment. The budget is a starting value the judge may raise within its `LlmQueue` call budget, and its truncation rule is in §5.1. If the budget runs out, or the checkpoint replication is off (`multiMachine.stateSync.sessionTranscripts.enabled`), the judgment rests on the excerpt alone or returns couldn't-check. The session is asked once, in its next turn, to record the wait or the next step.

As built (S6):
- **Claude Code only, for now.** Turn ends come from the native Stop hook (`HookEventReceiver` 'Stop'), mapped to the running session's Telegram topic and checked against the name's current incarnation. Codex and other engines report no Stop event to the server, so their projects are covered by the stopgap and the Chief of Staff's own checks until their capture lands in S7 (CMT-2416). <!-- tracked: CMT-2416 --> App conversations aren't captured yet.

  > **CMT-2416** — "Project Momentum S7: capture Codex turn ends for Momentum. Bind each running Codex topic session to its current rollout (the delivery observer's rollout binding or the resume map), tail task_complete records through a per-file cursor, and append them to the same durable turn-end queue S6 uses. Owned by echo-project-momentum; S6 ships Claude Code capture only."

- **The durable queue.** The hook path appends one line to a machine-local queue; a consumer drains it every 30 seconds through a byte cursor that advances only after the turn's records are accepted. An incomplete union, or a write that isn't accepted, leaves the event for the next drain. An event whose records are refused five times is skipped with a degradation report, so one bad event never blocks the machine's queue; an incomplete union is transient and never counts toward that.
- **Progress by fingerprint.** For each node the linked sources are its own check target (`pr-merged` PR, `ci-green` run) and the non-message evidence of waits holding it. The project's own result numbers with a value for that step are linked too: each stands with its best reading so far under one definition and one program version, cut off at the step's value. Only a better reading with a newer source time that is still fresh at the look counts, and it counts once: the number keeps its own start value, the best one any look has used, in a turn or between two. A number can add progress; without a reading, or at its first one, it changes nothing. One that is missing for a while, because its program changed, keeps the last value a look has used, so it goes on from there when it is back; only the newest twenty such values stay. Each assessment reads their current fingerprints with the wait checks' deterministic readers and stores them, pruned to the current linked sources, in the `momentum-freshness` record. Progress is a fingerprint that differs from the one recorded at the previous turn end (the turn baseline, which only a turn end moves; a re-assessment compares against it and carries it forward), with no clock comparison, so any machine can assess any turn from the replicated record. A failed read, or a first look with no baseline, is couldn't-check: never a stall, and never progress (the episode stays as it is). A failed read keeps the last known fingerprint. A node with no linked source can't show progress, so its runnable, uncovered stretch is a stall. A retried event compares against the baseline its first attempt used and is counted into an episode once.
- **The freshness record** carries the verdict, the stalled nodes and `nextAssessmentAt`. It is written by the machine that captured the turn, and by the lease holder's due-assessment pass. That pass re-assesses every project whose next assessment is due, and every enrolled project never assessed yet (enrollment reconciliation). It backs off from one interval after a turn end, doubling to an hour while nothing changes since its last look. It never writes a source into the turn baseline, so a source first seen mid-turn is still couldn't-check at the next turn end. A re-assessment closes an open episode on progress but never opens or extends one: only a turn end shows the session is idle. A project idle since before enrollment is woken through the stopgap's wake request (S7).
- **The Chief of Staff gate.** The action gate counts the newer of the Chief of Staff's own check and the freshness record as the fold's age, for every Chief of Staff action on an enrolled project, not only Momentum's wakes: the freshness shows the project's Momentum records were read recently (not the Chief of Staff journal, whose pause record the protocol still re-reads under its lock). With Momentum off, the getter returns nothing and the gate is unchanged.
- **Stop records** hold the episode, the turn-end count, the stalled nodes, a scrubbed excerpt of the last message (none at all when the scrubber reports an error or a cut; at most 8 KB) and the transcript checkpoint reference (`sessionId`, `seq`, `toOffset`, source machine) when checkpoint replication is on.
- **Wakes** run on the lease holder through the Chief of Staff attempt path (`claim` with `restart-inject`), which routes to the owning machine and applies its ownership, pause, stand-down, backoff and breaker checks. A routed claim counts as sent only when the owning machine's own outcome is `started`. Before a claim, a paused or parked project, or an unreadable pause or park state, isn't woken, and an assessment older than 15 minutes is refreshed first so the claim isn't refused as lagging. Each attempt has a durable `wake-intent` written before the claim, and its sent or refused result after. One interval after the send, the lease holder settles it: `turn-started` when a turn end came after the send, otherwise `lost`. A minted intent with no recorded result is never resent; it settles the same way. A lost wake, or a woken turn that ended without progress (one interval after that turn end), lets the next attempt go out; a refusal is retried no sooner than 30 minutes, as the next attempt; a refusal for the Chief of Staff's backoff (`next-action-not-allowed`) is held until its next-action time and retried as the same attempt; an episode gets at most six attempts (other refusals count, backoff holds don't), after which the Chief of Staff's own checks take it. The lease holder writes the settlement itself, where the paragraph above names the owning machine's settle().
- **The receiving side.** Each wake carries `[momentum-episode <key>]` and `[momentum-wake <id>]`. The session intake's check of those markers (drop a second wake for the same episode or id, and a wake while a turn is running) lands in S7 with inbox dedupe. Until then the six-attempt cap, the check-back spacing and the Chief of Staff path's own backoff bound repeats.
- **Server-only records.** `momentum-freshness`, `stop-record` and `wake-intent` are validated strictly, keep only their known fields, and are refused from any session.

As built (S7):
- **Codex turn ends** (CMT-2416). Every 30 seconds, each running Codex (`codex-cli`) Telegram topic session's current rollout is found through a read-only lookup of the inbound delivery store's database (the certified store itself isn't changed): the rollout of the newest delivery to that session by its tmux name, bound since the session started (the delivery that spawned the session may be created just before the start), with the newest-created row winning over an older one a sweep touched later. Each new `task_complete` record goes into the same durable turn-end queue. A per-file cursor starts at the file's end on first look, commits after each queued turn end, and skips past a single line longer than its 2 MB read window. With the inbound delivery store off (Stage B inactive), Codex projects get no turn ends; they are still re-assessed by the lease holder, and still woken through the stopgap's wake request, which opens the episode on the server's stall rule.
- **The heartbeat.** The lease holder's Momentum pass (re-assessments, then wakes, every interval) ends by writing a `momentum-state` heartbeat on the agent key with whether the pass completed. Coverage reports it; it doesn't change the health decision.
- **Stopgap routes** (bearer only, mounted before the `:key` routes; flag on but no Momentum runtime on this machine answers 503, never "off"). `GET /work/projects/momentum/enrolled` lists enrolled projects. `GET /work/projects/momentum/coverage` gives the heartbeat age and pass completion, and each enrolled project's next assessment and how overdue it is, in this server's milliseconds. `POST /work/projects/:key/momentum/wake-request {idleStartMs, alreadyWoken?}` is planned on the server: it uses any open episode for the project (an episode keeps its first idle start while later stalled turns extend it, so the start times aren't compared, unlike the paragraph above); with none, it opens one only when the newest assessment is a stall (`stalled` or `drifting`) and the session's work state reads idle on this machine (a session on another machine is `turn-state-unknown`). `alreadyWoken` records the stopgap's direct wake as the episode's sent attempt, unless Momentum's own wake is sent and not yet checked back, or minted within the last interval: then it answers 409 `already-sent` and the stopgap doesn't wake. The stopgap's own earlier direct wake never blocks its retry, which is recorded as a new attempt. Off answers 503. `staleIdle` marks a fresh look at an idle session whose assessment is overdue (a receipt, `alreadyWoken`, never counts as one). The word alone changes nothing. Only when this server's own complete read shows the next assessment more than four intervals overdue, with a runnable step no wait holds, does the route act. By then the newest assessment is older than the 15 minutes Momentum's own wake pass accepts, so that pass would send nothing. A missing lease heartbeat (older than 30 minutes, or none at all for a project enrolled that long) counts the same way while the next assessment is still ahead, once the newest assessment is older than those 15 minutes. A last assessment that planned no next one (idle, waiting) never counts; a project never assessed is due from its enrollment. After a start of the server, assessments from before the start don't count until a pass has completed since, or until four intervals have gone by, whichever comes first: after a long pause everything looks overdue although nobody failed to look. The route uses the open episode, or opens one, and delivers one wake through the owning intake. It answers `{ action: 'wake-delivered', episodeKey, mode, delivery, recorded }`. `delivery` is `typed` for an S10 project (under its reservation, once per episode) and `router-accepted` otherwise: the message router took the message, which is not proof that the session read it. Outside S10 the attempt is written down before the send and marked sent afterwards, so a lost answer, a failed record or a restart can't send it twice inside its check-back time. A send that was refused or reported as failed is marked as not made and costs no attempt. When the outcome is unclear (a lost reply, a throw), the attempt stays held until its check-back and counts; if the router reports a failure although the message went out, one more message can follow at the stopgap's next look. A repeat is refused `already-sent` until the attempt's check-back, and after six attempts `attempts-spent`. Paused, parked, busy, unknown turn state, a wake refused less than 30 minutes ago and Momentum's own outstanding wake refuse as before, and a failed send answers 503. Known limit: when Momentum's own wake is recorded as sent and the whole wake pass has stopped, nothing checks it back, so this route keeps answering `already-sent`.
- **The stopgap** (Echo's `.instar/scripts/project-wall-idle-check.py`) reads both lists once per run, keeping the last known enrolled list when it can't read it. For a healthy enrolled project (heartbeat under 30 minutes, assessment no more than four intervals overdue) it sends nothing itself: it asks the server to open or use the episode, so Momentum's wake pass wakes it, including a project idle without a stalled turn end. When the server answers `turn-state-unknown` (a session it can't see) nothing is sent. When it answers `attempts-spent` (all six wakes used on the open episode), the hourly note to the Chief of Staff names the project. Four intervals rather than two: past that, the newest assessment is older than the 15 minutes Momentum's wake pass requires, so Momentum would re-assess before waking, and the two can't both wake inside the window. For an enrolled project Momentum isn't covering, the stopgap reports its fresh look (`staleIdle`) and the server delivers the wake; only the answer `wake-delivered` counts as a wake, any refusal means none, and a delivery that can't be confirmed is named in the hourly note. `alreadyWoken` is only the receipt for a direct wake made earlier, never a request. Its one retry after a wake that didn't take goes through the same decision. Projects that aren't enrolled are woken as before. Projects woken because Momentum wasn't covering them are named in one note to the Chief of Staff, at most hourly.
- **Receiver-side dedupe.** The Chief of Staff's inject executor, which carries every Momentum wake, drops a wake whose `[momentum-wake <id>]` was already delivered on that machine, or a second wake for the same `[momentum-episode <key>]` within five minutes. A wake is recorded only once delivered, so a refused or held-back claim retried under the same id still gets through. A dropped wake counts as delivered. Direct stopgap wakes go through the session-message path, which doesn't read the markers; the server's `already-sent` refusal and the recorded `alreadyWoken` attempt keep the two from both waking one episode.

As built (S10):
- **Turn-end continuation receipts** (docs/specs/project-momentum-s10-continuation.md). Dark behind `projectMomentum.enabled` and its own gate, `stateSync.projectMomentumS10`. A receipt matcher reads the Codex rollout envelope or the server-derived Claude Code transcript and writes a `wake-receipt` before the turn's freshness and stop record. The machine that runs the session keeps one generation-numbered reservation per binding, and every automated nudge goes through it: Momentum wakes, stopgap actions (through the new `POST /work/projects/:key/momentum/stopgap-wake`), Chief of Staff restarts and redirects (refused `momentum-outstanding` while another delivery is held), and any future dispatch. A reservation is released only by a backed receipt, a confirmed cancellation, `inject-failed` before any key, or `outcome-unknown`; a stuck one goes to agent repair, never the owner. Every turn end that leaves runnable work opens an episode and wakes at once, and a productive chain is woken at each turn end up to `projectMomentum.chainedWakesPerDay` a day. Leaving S10 mode drains first, and the enrolled list shows draining bindings. The read route's `continuation` field shows the binding mode, the held delivery and the `stall-to-next-step` measure.

### 7. Surfaces

- **Read:** `GET /work/projects/:key/momentum` returns the `momentum-state` record. A principal-scoped dashboard or app session gets the view that person is allowed to see. A bearer agent token gets the neutral view: statuses, targets and neutral reason lines. Quotes, excerpts and audience-scoped reasons go only to people who can see the source conversation.
- **Write (project session):** all of these routes are new.
  - `POST /work/projects/:key/momentum/nodes` and `POST /work/projects/:key/momentum/waits` accept writes only from the session the bind-token resolver described below binds to `:key`, and refuse any other caller. The caller is identified by its per-session bind token (`INSTAR_BIND_TOKEN`, sent as `X-Instar-Bind-Token`). The server mints it at spawn and delivers it only through the spawned session's own environment. It is HMAC-signed, verified without stored state, and names the session and the session's own bootstrap conversations (`src/core/conversationBindToken.ts`). A session-name header, a client-chosen id or the agent bearer token alone is refused. (An earlier draft named the `LedgerSessionRegistry` credential pair. Review found that its ids are client-chosen and can be bound by any bearer holder, so it isn't used.) The write is accepted only when `:key` is one of the token's own conversations, the token's tmux session is still running, and a complete Chief of Staff read shows a confirmed, open binding for that key. If any link is missing or unreadable, the write is refused. Node dependencies inside the project must name nodes that exist, and a write that would close a cycle is refused. Writes are rate-limited per session.
  - `POST /work/projects/:key/momentum/self-judgments` takes a self-judged verdict under §5.3: `{kind: "wait", waitId, verdict: "keep" | "end"}` or `{kind: "done", nodeId}`. It uses the same credentials and checks as the two routes above. The server plans the record from the folded project and the judge's own outage recorder, never from the request, and refuses it (409, with the reason) unless every §5.3 rule holds. The record is written as `project-session` with the outage id; a self-judged verdict without one counts for nothing.
  - `POST /work/projects/:key/momentum/judgments` is the same, and also refuses unless an outage covers it (§5.3).
  - `POST /work/projects/:key/momentum/check-request` lets the bound session ask for a check run. Only the server's runner writes the result.
  - `stop-record`, `check-result`, `wake-intent` and `momentum-state` are server-only types, refused on every session write route with no exception.
  - The stopgap asks for a wake with `POST /work/projects/:key/momentum/wake-request`, using the agent bearer token plus the stopgap's job identity. Any holder of the bearer token could make that call. That is accepted, because the server mints the intent itself, deduplicates it per stop episode, re-checks that the project has runnable work, and applies the brakes. The server mints the `wake-intent` itself and deduplicates it per stop episode. It never accepts a record written by the client.
- **Owner:** the Work page shows each project's next node, its target and forecast, and any open wait in plain words, with a history of the judge's accuracy and of avoidable waiting hours over time. The priority control is PR 3678's.
- **Agent awareness:** one entry file, `src/data/awareness/project-momentum.md`. It reaches existing agents through the feature-notes rebuild on update, with a migration test. Instar has no project brief template, so the first time a bound session writes or is asked to write a tree, the server returns the tree and wait instructions inline in the response.

### 8. Relation to the held plan

This step builds three things from the held stall-prevention plan:

- its wait fields: objective, accountable party, dependency (`evidence` and `holds`) and review deadline
- its trusted evidence types. The held plan let new types in after provenance, objective and deduplication checks. In this step the list is closed, and adding a type takes a reviewed change
- its definition of progress

The plan's stall clock (default 40 minutes), its watcher-of-the-watcher, Codex intake tracking and its idle-capacity check aren't built here. The owner chose to fold the plan into this design (F11). Those parts are retired, and this design's judge and wait checks replace them. The stopgap keeps observing enrolled projects. It is retired once the live record shows the judge covering what the stopgap covered.

### 9. No pilot: applied to every project

The owner's comment (owner:7899854f): "I would rather us not start with a pilot but start applying this directly and adjust as needed."

After the replay passes, every active Echo project is enrolled the same day. Writes are staggered through the outbox (§1) so that the journal's rate bucket isn't exhausted. Easy Setup's tree is imported first.

When a project is enrolled, it is reconciled straight away. The lease holder reads its done items, its last turn-end event and its current session state. Any project with unfinished work and no live turn gets a durable next assessment at once. It is judged in the next wait-check pass and woken if needed, so a project that was already idle at enrollment isn't left without a check. Every other project's session writes a coarse tree in its next turn, with the first level taken from its done items. The topic hears about a change only when it needs the owner, or when it materially changes how the system works.

### 10. Rollout and maturation

The feature is off by default behind `projectMomentum.enabled`.

**Replay on a throwaway test agent** (before Echo). The replay set is:

- the recorded stalls: the 27 Nov drift, the 28 Nov 01:05 to 10:24 quiet window, and the Windows App silent self-timer and one-shot exit
- an evidence source that stays offline
- a woken project that keeps stopping
- a prompt-injection string inside wait evidence
- a lease handoff with a wake already queued
- a project with exhausted quota recovering at reset
- a private turn followed by its access being revoked
- a passing check whose artifact doesn't deliver the result
- a project already idle when it is enrolled
- two command checks due at once on one machine, and a test command with an empty file list
- an App Store review wait with only a note
- an agent-fixable wait naming the owner
- a wake whose acknowledgement is lost straight after it was accepted
- reciprocal dependency edits made on two machines
- a mislabeled wait whose evidence shows a real block
- an owner-paused project
- a session posting a judge verdict with no outage
- a peer-written `command` check, which must not run on the lease holder
- a sandboxed session's command check trying to write outside its workspace, which must be refused
- a wake request for a busy session, which must open no episode
- a scheduler frozen before its first assessment comes due
- each of the three attempt-path refusals (lagging fold, restart backoff, owner lease lapsed)
- an accepted wake after which no turn starts, which must be woken again
- a readable enrolled list with the Momentum heartbeat missing, where the stopgap must resume
- a stopgap crash between direct delivery and its log write
- an unchanged failing test repeated across scheduled checks, whose progress time must stay fixed
- a new turn starting between assessment and wake dispatch
- lease takeover with replication delayed, with combined spend within the ceiling
- a dependency edge to another project's node, which must get a first look
- churn on a shared PR that the project's session didn't author, which must not count as progress
- a session posting a passing command `check-result` it never ran, which must be refused
- a session forging the session-name header on a write route
- a source offline for 6 hours, with at most one judge call per wait
- a project with no runnable node and no wait
- a wait naming the owner that the judge finds not real, which must create no owner card
- a session filing fresh waits on every turn, and filing a not-real wait again unchanged
- an injected "the owner must act" string inside wait evidence
- one open PR cited by two nodes, only one of which needs it, where the other must stay runnable (both nodes' states asserted)
- a direct stopgap wake followed by delivery of the pending intent for the same episode, with one acceptance
- lease takeover between a provider accepting a call and the spend settling
- the server stopping right after a Stop hook returns, recovered without another turn
- the exact bearer response after access is revoked, which must hold no model prose
- a frozen wait-check worker with a healthy lease, which the stopgap must report
- a not-real verdict on a node another wait still holds, which must produce no wake
- judge calls failing with transport errors (an outage opens) and with spend-cap refusals (no outage)
- a new wait whose first look fails, which must show `unjudged`
- a list-only outage longer than 30 minutes while Momentum is healthy, with exactly one accepted wake across both paths
- a session that commits and ends its turn with runnable work left and no wait, which must get its next assessment and, if there is no linked progress, a wake
- a bound session posting `status: done` or `checkAccepted` itself, including for an owner-confirms item, which must be refused
- quota recovering while the judge budget is used up and a second wait still holds the node
- the enrolled list unreadable, and the flag turned off

The replay passes when every case gets the correct record and action, and two independent model readings of the replay log agree on that. Each case's expected record and action are written into the replay fixture before the run starts. There are also these requirements on the verdicts:

- Wake decisions: Momentum's decision to wake or leave each paired case alone must be wrong fewer times than the stopgap's, scored against the same fixtures.
- Wait verdicts are scored separately, against independently labeled blocking evidence. Each fixture states its expected record and action as deterministic assertions.
- Done verdicts must agree with the fixed default, "not done until the check passes and done-verified confirms", on every paired case. Any disagreement must be justified by the independent readings.
- Self-judged verdicts must match the judge's later review.
- Checks and wakes must settle. With a source offline for 6 hours, the check count stays within the backoff schedule and there is at most one wake per stop episode.

As built (S9): the replay is tests/unit/momentum-replay.test.ts over the world in tests/replay/momentum/. It runs the real capture, wake, wait-check, judge, command-runner, spend-ledger, fold and route code on one in-memory store that validates every record with the production schema. Only the model, the source reads, the Chief of Staff claim and the sandbox runner are scripted. Each case's expectations are fixed in the case before it runs. `MOMENTUM_REPLAY_LOG` writes the log for the two independent readings. The stopgap cases run Echo's installed script through a scripted server and skip, naming the reason, where it isn't present. The replay and its reviews found these gaps, now fixed:
- a push by someone else to a PR the node names counted as progress (§6). Capture now records the head commit's author (its login, or an email no account links) and counts a state change, or a new head authored by one of the agent's own identities (its GitHub login and its git commit email). Known limit: every session of one agent shares those identities, so another session of the same agent pushing to that PR still counts. No source records per-session pushes today;
- a dependency on another project's node was ignored (§3). Each unmet cross-project edge is now a dependency wait the judge looks at, at most 8 per project; edges past that cap are reported and hold nothing. A dependency on a judge-accepted dropped node counts as met. An unfinished root with nothing runnable and no covering wait gets a root-idle look. Dropping a node needs the judge's accepted drop;
- a wait re-filed unchanged after a not-real verdict re-blocked its nodes (§4.1). It now covers nothing until judged, node by node, whatever its id or evidence order;
- a due re-assessment that found a stall never opened an episode, so a project that made progress, ended its turn and went quiet was not woken (§5.3, the 28 Nov quiet window). It now opens the episode and wakes the project under the Chief of Staff's brakes.
Open: on Echo those brakes use a 24-hour cadence, so a project that stalls a second time on the same day is detected and its wake held, recorded as declined, until about a day after the first wake. Slice S12 amends this for Momentum projects.

**Tripwire.** On Echo, either judgment type drops back to its fixed default (waits are kept, nodes aren't marked done) when the judge's later review disagrees with more than 20% of self-judged verdicts in a week, or when the rate of reopened done nodes is above the replay's rate. It returns only through the maturation review. The tripwire can only tighten. If the replay's reopen rate is 0, a single reopened node trips it, and that is intended. A trip is recorded as an agent-wide `momentum-state` record, so it holds after the week's evidence ages out. The maturation review clears it by recording the time in `projectMomentum.tripwireClearedAt.wait` or `.done`; a trip after that time trips again.

**Deviation recorded.** The owner ruled out a pilot (owner:7899854f). The Judgment Within Floors standard asks for evidence before authority. This design takes that evidence from the replay rather than from a live shadow period. That is a scoped deviation for Echo only. Other agents still go through the full maturation ladder.

**Development agent (Echo first):** live on every project. Momentum is turned on only once every pool machine advertises the `stateSync.projectMomentum` capability, through the replicated-store foundation's existing peer-advertised gate. That gate emits a kind only to peers that advertise it. Evidence for each judgment type is computed from the momentum records against the baselines in §5.4.

**Review and promotion.** A machine check raises the case for the existing maturation review when each judgment type has at least 10 verified cases. The reviewer can also take up the case earlier, and record why. This trigger is outside the judge's override reach. The maturation ladder process, with its recurring model review and two independent readings, decides any promotion. Fleet default-on lands only through a reviewed pull request. On the fleet, the comparison is against recorded ground truth only, because the stopgap is Echo-local.

### 11. Not in this step, and tracked follow-ons

**Where the run ends.** The build ends when the change is merged with the flag off, the replay passes on the throwaway test agent, these commitments exist, and Echo's stopgap change (§5.3) has landed. The run's next action, which it takes itself without asking, is to turn Momentum on for Echo once every pool machine advertises the capability. If a replay case fails, the run fixes it and replays again without asking. If the two model readings disagree, a third reading decides.

At build start, this run creates a commitment for each item below:

- A priority grant for team members, issued by the owner from the app, and setting priority by message through a confirm flow. Owner: Token Pacing (author of PR 3678). Review date: 5 Dec. The owner's decision is needed before it is built.
- Resolving PR 3678's hold, which needs a fail-closed owner write with authenticated app approval. Owner: Token Pacing. Review date: 2 Dec.
- The stopgap's brake gaps: a lost first wake is never retried, and a stated wait time can outlive its dependency. Owner: the Chief of Staff. Review date: 1 Dec.
- Moving other wait kinds onto the wait-check service. Owner: Project Momentum, one commitment per kind. Review date: 5 Dec.
- Step 2: Token Pacing throttling by priority, and ordering internal turns by priority. Owner: Project Momentum together with Token Pacing. Review date: 3 Dec.
- Building the daily purpose review into Instar for every agent (§2a): slice S11, CMT-2422, owned by Project Momentum from Project Alignment's converged design. Project Alignment runs Echo's version until it lands.

### 12. Standing projects

Standing projects, such as Machine Stewardship and Token Pacing, have health checks in place of an end goal. Their sessions write the checks as typed checks (§5.2). The wait-check service schedules them on the same cadence rules. Read-only checks run on the lease holder, and command checks run on the origin machine under §5.2's limits. A failed check is always recorded, and the judge decides how urgent the repair is. Improvement work goes under an ordinary tree.

## Maturation plan

- **test-agent-live:** a throwaway test agent replays the recorded stalls and every case listed in §10. Before Echo is enrolled, two independent model readings must agree that each case got its expected record and action.
- **dev-agent-live:** live and acting on every Echo project (§9), once every pool machine advertises `stateSync.projectMomentum`. The tripwire in §10 drops either judgment type back to its fixed default if live evidence goes bad.
- **fleet:** default-on for every agent only through a reviewed pull request, opened after the maturation review authorizes it. On the fleet, the comparison is against recorded ground truth, because the stopgap exists only on Echo.
- **graduation criterion:** the maturation board review reads the §5.4 evidence. That covers wake decisions against the stopgap, wait verdicts against labelled blocking evidence, done verdicts against the fixed default and later independent review, self-judged verdicts against the judge's review, owner cards per day and how many were agent-fixable, detection lag, and spend. The review is raised once there are 10 verified cases per judgment type, or earlier with a reason. It promotes on judgment from that evidence, never on a timer or a single number.
- **dark-window:** 2 weeks on Echo after enrollment. Past that, the board raises it as dark too long.
- **ladder:** projectMomentum

## Numeric defaults

Every number here is a starting value. The arbiter named in the table may override it for a specific case. Each override is recorded as a `momentum-override` with its reason. There are three exceptions:

- Safety brakes can only be tightened by the judge: the source breaker, the backoff ceiling, the couldn't-check count and the wait-check gap. Only the scheduler may lengthen a gap, and it has to record a reason.
- The review trigger is outside the judge's reach.
- `rotateKeep: 0` is not a judgment. Its basis is irreversible consequence: rotating would delete live records.

| Default | Value | Arbiter |
|---|---|---|
| Wait-check interval | 3 minutes | wait-check scheduler, which can stretch it as `LlmQueue` budget shrinks |
| Source read backoff | doubling from 3 minutes, never beyond 30 minutes, `recheckAt` or the source's health recovering | wait-check scheduler; the judge can only tighten it |
| Source breaker | 10 consecutive failures, about 3¾ hours of backoff under the 30-minute ceiling | wait-check scheduler |
| Momentum daily budget | 300 cents, split between `momentum-wait-check` and `momentum-judge` with 40% reserved for the judge | owner, through config; the scheduler can only spend less |
| Pass size and small-model interval | derived from measured cost per check and the remaining `momentum-wait-check` budget | wait-check scheduler |
| Outage threshold | 3 consecutive transport errors or timeouts on judge calls; probes every 5 minutes; after 4 hours, self-judged dones stop and self-judged keeps can't be renewed | outage recorder (tighten only) |
| Command checks | one in flight per node revision, at most every 30 minutes per node. Slot-holding commands run one at a time, and light commands run within the host semaphore | the runner (tighten only). Only the wait-check scheduler may set a shorter interval, and it records why |
| Couldn't-check results before held nodes show `unknown` | 3, excluding daily-cap results | judge (tighten only) |
| Stop-record excerpt | 8 KB, so the record stays well under the 80 KB line cap and ten fit in one judge prompt | judge, within the line cap |
| Judge transcript budget | 20 checkpoint chunks | judge, within its `LlmQueue` call budget |
| Inline judgment history | newest 5 per wait, plus counts | `momentum-state` builder, within the 80 KB line cap |
| Near-term step size | about 2 hours (the owner's words) | project session |
| Tree size | whatever fits `momentum-state` under the 80 KB line cap, paged beyond that | `momentum-state` builder |
| Outbox rate | a self-paced budget of 50 writes and 10 a second, inside the journal's per-kind bucket (100, 50/s), ordered by project priority, then by record type (verdicts and wakes first), with a minimum share per project | outbox |
| Stopgap fallback | the Momentum lease heartbeat missing for 30 minutes | the stopgap's own config; the server uses the same 30 minutes for `staleIdle` |
| Start-up pause for `staleIdle` | until the first completed pass, four intervals at most | with the assessment interval |
| Tripwire | 20% review disagreement in a week, or reopened done nodes above the replay rate | maturation review (tighten only) |
| Review trigger | 10 verified cases per judgment type | maturation reviewer, who may take a case up earlier with a reason |
| Compaction | superseded `momentum-state` versions after 24 hours, every other record type after 30 days. Non-destructive, and the latest record per key is always kept live | Instar maintainers, through a reviewed change |

Overrides that keep going the same way are reported to the maturation review as a sign that the default is wrong.

## Decision points touched

| Decision point | Classification | Floor and arbiter |
|---|---|---|
| Who may set a project priority | invariant; basis: enumerable-domain; evidence: PR 3678's route accepts only a verified dashboard operator session (`ownerProof`), this step adds no write path, and the team record has no priority grant (`GrantAccess` is read or use) | owner only, through PR 3678; refusal is the default |
| Daily priority suggestions | judgment-candidate | floor: one summary card per assessment; a suggestion never sets a priority; arbiter: the owner |
| Repeating a refused suggestion | judgment-candidate | floor: not repeated without recorded new evidence; arbiter: the Chief of Staff, auditable |
| Wait real / not-real / couldn't-check | judgment-candidate | floor: couldn't-check is never negative; a not-real verdict can only end the wait and wake the project through the existing attempt path and brakes; arbiter: the wait-judgment entry point, or the project after a server-recorded outage (self-judged, reviewed later) |
| Wider pause than a wait's held nodes | judgment-candidate | floor: by default other work continues; arbiter: the wait-judgment entry point, with a recorded reason |
| Node done | judgment-candidate | floor: needs a server-recorded passing accepted check; `owner-confirms` items only through the owner; root never self-judged; self-judged done is provisional; arbiter: the done-judgment entry point |
| Check accepted as proof | judgment-candidate | floor: acceptance is bound to a hash of result, check and done item, and any change clears it; a fix needs reproduce-then-clear; command checks run only on the origin machine; arbiter: the done-judgment entry point at activation |
| Judge outage (unlocks self-judging) | judgment-candidate | floor: opened only by the Momentum outage recorder after 3 consecutive transport errors or timeouts on judge calls; admission refusals and parse failures never count; closes on the first answered call; arbiter: the outage recorder, which can only tighten the count |
| Dependency cycle after merge | invariant; basis: enumerable-domain; evidence: the merged graph is a finite set of edges, and marking every node in a cycle not-runnable is the same on every replica | no edge is dropped; sessions repair it |
| Unrecorded stop record | invariant; basis: enumerable-domain; evidence: three recorded facts decide it (turn-end event, node state, wait records), and the record itself is only a signal | signal only |
| Wake after a stall (runnable node, no covering wait, no linked progress) | judgment-candidate | floor: a wake is the default, through the existing attempt path, park and weekly breaker, with a `momentum-freshness` record and a check-back assessment after each wake; arbiter: the judge, which may decline only with a recorded reason |
| Progress | judgment-candidate | floor: only output linked to the node counts; the project's own tree and wait writes never count; unlinked output means drifting; unreadable sources give couldn't-check; arbiter: the existing Chief of Staff progress fold |
| Cheap wait check | judgment-candidate | floor: a check can only call the judge sooner and never end a wait, except a quota-throttle wait that an authoritative quota reading clears deterministically (recorded with that reading); arbiter: the wait-check scheduler |
| Wake after a not-real wait | judgment-candidate | floor: the existing Chief of Staff attempt path, park and weekly breaker; arbiter: the judge within those brakes |
| Tree stale, or tree and done items disagree | judgment-candidate | floor: recording only; blocks done judgments on affected nodes; arbiter: the daily purpose review |
| Replay pass and promotion | judgment-candidate | floor: off by default; the machine check only raises review; arbiter: the maturation ladder's two independent readings |

## Multi-machine posture

Unified. A new kind needs entries in `ReplicatedKindRegistry`, `JOURNAL_KINDS`, the record schema union and the `stateSyncReceive` advert. Every momentum record replicates through the new `project-momentum-record` journal kind, and every machine reads its committed copy locally. Full transcripts stay in the existing `session-transcript-checkpoint` replication, which carries its own audience checks. The wait-check service and the judge dispatch run on the Chief of Staff lease holder. A new holder reads the next check times from the replicated wait records and spreads overdue checks over one interval. Wakes and verdicts are fenced on the lease epoch. Wake intents keep a stable id across handoffs, and the machine that owns the conversation re-checks ownership when a wake fires. The merged dependency graph is recomputed on the lease holder. Only live session liveness can read couldn't-check when a machine is away. No state surface is machine-local. Command checks have execution locality: they run in one machine's working directory, and their results replicate.

## Frontloaded Decisions

- **F1. Deadline rule.** An aggressive target next to an honest forecast. The owner chose this, replying "yes" in Telegram topic 150870 at 14:32 PT on 28 Nov to the ask in message 150922. The literal 100x formula is not built.
- **F11. Held plan.** It is folded into this design and won't be approved as written. The page's decision line, on version 5 of document 2001475e, read: "Go ahead this way, with an aggressive target next to an honest forecast in place of a literal 100x rule?" The page's recommendation said the held plan "wouldn't be approved as written", and the owner's "yes" answered that line. The page also said the 40-minute clock would become an input the judge weighs. In this design that input is the progress definition and the wait checks (§4, §6), not a separate clock. Its parts that aren't built here (§8) are retired in favour of this design. Echo withdraws the held plan's open approval card once this spec converges.
- **F2. Who may set priority.** Owner only in this step. A team grant is a follow-on that needs the owner's decision.
- **F3. Judge unreachable.** The project is its own fallback judge after a server-recorded outage, within §5.3's limits (owner:dac96059).
- **F4. No pilot.** Test-agent replay, then every Echo project (owner:7899854f).
- **F5. Wait checking.** A server-side shared wait-check service: deterministic reads first, GPT Luna or Jev second (owner:c0caf039).
- **F6. Wide pauses.** Only on the judge's recorded verdict.
- **F7. Cost.** Checks and judgments go through Momentum's own `LlmQueue` instance and its two metered component budgets, which default to 300 cents a day in total with a 40% reserve for the judge. The first week on Echo measures the cost per check and per judgment. The Project Momentum session then retunes the defaults. A budget raise stays within the owner's standing $50-a-day discretionary grant.
- **F8. Tree ownership.** The tree belongs to the project record, not the session.
- **F9. PR 3678.** This step only reads its priority. It adds no write path and doesn't wait for PR 3678 to merge. Resolving the PR's hold is Token Pacing's follow-on (§11).
- **F10. Held plan parts built here.** The wait fields (`objective`, `accountableParty`, `reviewDeadline`), the closed evidence types and the progress definition (§8).

## Related work

```related-work-json
{
  "observedAt": "2026-12-31T17:27:48Z",
  "paths": [
    "src/core/MomentumPrioritySuggestions.ts",
    "src/core/MomentumPrioritySuggestionService.ts",
    "src/server/projectMomentumRuntime.ts"
  ],
  "keywords": [
    "priority suggestions",
    "priority register",
    "project momentum"
  ],
  "mergedLookbackHours": 336,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "locator": "evidence:work-projects-read-20261231",
      "evidence": "The Work list contains Project Momentum.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "project-momentum",
          "decision": "extend",
          "reason": "This change extends the existing priority assessment."
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "locator": "repo:docs/specs/project-momentum-s11-purpose-review.md",
      "evidence": "Searched the specifications for priority suggestions and the service name.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "project-momentum-s11-purpose-review",
          "decision": "reuse",
          "reason": "Keep the timing and visibility rules for purpose reviews."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "evidence": "The five open pull request titles returned by GitHub covered other work.",
      "matchCount": 0,
      "matches": []
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "locator": "repo:8eaa8023bc",
      "evidence": "Reviewed the recent history of both priority modules on main.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "#5715",
          "decision": "extend",
          "reason": "Restore the daily assessment with evidence checks before saving and opening the card."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "locator": "evidence:projects-read-20261231",
      "evidence": "The project registry contains Project Momentum.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "project-momentum",
          "decision": "extend",
          "reason": "The existing project owns the daily assessment."
        }
      ]
    }
  }
}
```

The measurement check extends the existing milestone review. It uses the readings from ProjectMetricsService and the existing lease holder in MomentumCheckService. The wake and wait rules reviewed below stay unchanged.

The document check was looked at again on 29 December 2026: no open pull request and no other waiting change touches it. It uses the existing document reads and the existing judge.

## Open questions

*(none)*
