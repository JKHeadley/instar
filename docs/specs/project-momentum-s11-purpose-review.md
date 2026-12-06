---
eli16-overview: docs/specs/project-momentum-s11-purpose-review.eli16.md
tier: 2
title: "Project Momentum S11: the daily purpose review built into Instar for every agent"
slug: project-momentum-s11-purpose-review
status: converged
author: echo (Project Momentum session)
owner-source: ["Telegram topic 141385 (Chief of Staff), message 149878, 2026-11-26 15:00 PT: Project Alignment is \"a fundamental role that all Instar agents could benefit from and might be good to make as a built-in, standing project\"", "Telegram topic 141385, message 149884, 2026-11-26 15:09 PT: \"a weekly review is not enough. It needs to be daily at least\"", "Telegram topic 149855 (Project Alignment), message 150286, 2026-11-27 10:47 PT: \"It’s extremely troubling that this of all projects drifted out of alignment. We need to solve this!\"", "Telegram topic 149855, message 150685, 2026-11-27 22:42 PT: \"I think your re-grounding check should happen every few hours\"", "Telegram topic 149855, message 150818, 2026-11-28 10:24 PT: \"We need robust infrastructure that keeps all projects aligned.\"", "Telegram topic 149855, message 151429, 2026-11-29 02:07 PT: \"We need to work toward robust infrastructure for keeping all projects align.\""]
parent-principle: "Close the Loop"
parent-standards: ["Structure > Willpower", "Verify the State, Not Its Symbol", "Attributed Statements Trace to Their Source", "Judgment Within Floors", "Signal vs Authority"]
builds-on: ["docs/specs/project-momentum-registry-additions.md (§1 records and outbox, §2 priority register, §2a purpose review reader, §3.2 tree checks, §5 judge, §6 turn-end capture, §12 standing projects, F7 cost)", "docs/specs/project-momentum-s12-states.md (wait states and owner cards)", "src/core/MomentumPurposeReview.ts (the S8 reader, unchanged by this slice)", "src/core/MomentumPrioritySuggestionService.ts (S8 daily assessment; gains one call to S11's use-time access filter, §7)", "src/core/MomentumSpendLedger.ts and Momentum's own LlmQueue instance", "src/core/MomentumEvidenceReaders.ts (trusted progress adapters)", "src/core/StuckInputSentinel.ts and src/core/SessionManager.ts recordStrandedDraftMarker (used by the existing framework-aware path, §6)", "src/core/PendingInboundStore.ts (durable custody; S11's delivery rows live in their own SQLite file and never in src/core/InboundDeliveryStore.ts, §6)", "src/core/KeyedLease.ts (the GitKeyedLeaseStore contract the slot final follows, §7)", "src/core/MeshRpc.ts (the router-only command family the brief intake, brief revalidation and spend acknowledgement join, §8, §12)", "src/messaging/notificationCategories.ts", "Project Alignment's converged design: .instar/state/handoffs/project-alignment/project-alignment-builtin-section-20261128.md (Echo agent home)"]
amends: "docs/specs/project-momentum-registry-additions.md §2a (Daily purpose review: reused, not rebuilt)"
tracked: "CMT-2422"
review-convergence: "2026-12-03T01:25:16.583Z"
review-iterations: 6
review-completed-at: "2026-12-03T01:25:16.583Z"
review-report: "docs/specs/reports/project-momentum-s11-purpose-review-convergence.md"
related-work-review-sha256: 5dab60aabbcf63a597afd2e728d3fe5e7a67320799b62cdabf5f65721debb36c
cross-model-review: "codex-cli:gpt-6.2-astra (November design rounds)"
cross-model-review-reason: "December scoped refresh independently reviewed; no fresh external design round"
approved: true
approved-by: "Echo Project Momentum, December 2, after the exact-body independent review of the related-work and current-main corrections. The November design rounds and the separately reviewed December refresh are recorded in the convergence report."
---

# Project Momentum S11: the daily purpose review built into Instar for every agent

## Related work

```related-work-json
{
  "observedAt": "2026-12-03T01:17:08Z",
  "paths": [
    "src/core/SessionManager.ts",
    "src/messaging/MessageDelivery.ts",
    "src/server/projectMomentumRuntime.ts",
    "docs/specs/project-momentum-s11-purpose-review.md"
  ],
  "keywords": [
    "Project Momentum",
    "purpose review"
  ],
  "semanticScope": "Replacement for closed PR #4146, including the current main submission and wake seams.",
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "locator": "evidence:echo-projects-api-20261202",
      "evidence": "Read the local projects API, which returned 30 records and identified the two active projects by title.",
      "matches": [
        {
          "ref": "project-momentum",
          "decision": "extend",
          "reason": "S11 adds the built-in purpose review to the existing Momentum project."
        },
        {
          "ref": "project-alignment",
          "decision": "reuse",
          "reason": "Keep the existing Echo prototype as the reference during paired observation."
        }
      ],
      "matchCount": 2,
      "coverage": "checked"
    },
    "open-specs": {
      "locator": "repo:docs/specs",
      "evidence": "Searched main’s tracked spec paths and the claim-check title and headings search; read the Momentum handoff for later drafts.",
      "matches": [
        {
          "ref": "repo:docs/specs/project-momentum-registry-additions.md",
          "decision": "extend",
          "reason": "Reuse the records, purpose-review reader and suggestion service already defined by the Momentum stack."
        },
        {
          "ref": "repo:docs/specs/project-momentum-s12-states.md",
          "decision": "reuse",
          "reason": "Use its wait-state and wake policy already on main."
        },
        {
          "ref": "repo:docs/specs/project-anchor-batch-confirmation.md",
          "decision": "set-aside",
          "reason": "It covers project anchor confirmation, not the periodic built-in purpose review."
        },
        {
          "ref": "Project Momentum S10 continuation draft",
          "decision": "set-aside",
          "reason": "Continuation is a separate change. Keep its review and publication separate."
        },
        {
          "ref": "Project Momentum S13 wake reach and checkpoints draft",
          "decision": "set-aside",
          "reason": "Wake reach and continuation checkpoints do not supply the periodic reviewer."
        },
        {
          "ref": "Project Momentum S14 standing projects draft",
          "decision": "set-aside",
          "reason": "Project registration and standing-mode rollout are separate from the S11 observation service."
        }
      ],
      "matchCount": 6,
      "coverage": "partial",
      "limit": "Search covers tracked specs, the claim-check keyword scan, and the Project Momentum handoff drafts."
    },
    "open-prs": {
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "evidence": "Ran the live title search and the claim-check on SessionManager, MessageDelivery, Momentum runtime and the S11 spec.",
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4132",
          "decision": "set-aside",
          "reason": "Keep the owner-card slice independent. It is not an ancestor of the surviving S11 head."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4179",
          "decision": "set-aside",
          "reason": "Turn-end continuation has its own review and PR."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4072",
          "decision": "set-aside",
          "reason": "The corresponding earlier Momentum slice is already present through the stack merged in #4113."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4078",
          "decision": "set-aside",
          "reason": "The corresponding earlier Momentum slice is already present through the stack merged in #4113."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4079",
          "decision": "set-aside",
          "reason": "The corresponding earlier Momentum slice is already present through the stack merged in #4113."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4087",
          "decision": "set-aside",
          "reason": "The corresponding earlier Momentum slice is already present through the stack merged in #4113."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4091",
          "decision": "set-aside",
          "reason": "The corresponding earlier Momentum slice is already present through the stack merged in #4113."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4095",
          "decision": "set-aside",
          "reason": "The corresponding earlier Momentum slice is already present through the stack merged in #4113."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4099",
          "decision": "set-aside",
          "reason": "The corresponding earlier Momentum slice is already present through the stack merged in #4113."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4212",
          "decision": "set-aside",
          "reason": "It expands confined member conversations. Preserve existing confinement checks in the S11 submit observer."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4209",
          "decision": "set-aside",
          "reason": "It adds a framework independently of the S11 submit observer."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4192",
          "decision": "set-aside",
          "reason": "It sanitizes error reporting, which the submit observer does not change."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4181",
          "decision": "set-aside",
          "reason": "It changes the idle-throttle settle gate."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4110",
          "decision": "set-aside",
          "reason": "It captures practice-fold replies from transcripts for a different consumer."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3976",
          "decision": "set-aside",
          "reason": "It carries approved project purpose into recovery summaries and does not run the periodic review."
        }
      ],
      "matchCount": 15,
      "coverage": "checked"
    },
    "recently-merged-prs": {
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Apr%20is%3Amerged",
      "evidence": "Ran the seven-day claim-check and merged Project Momentum title search. Verified #4153 independently by pull-request readback.",
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4113",
          "decision": "reuse",
          "reason": "Main includes the parent Momentum stack."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4120",
          "decision": "reuse",
          "reason": "Main includes the old S11 base’s wait-state policy."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4153",
          "decision": "reuse",
          "reason": "Keep framework-aware agent message submission and its existing Codex draft recovery."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4174",
          "decision": "extend",
          "reason": "Attach attribution to successful physical submit while keeping asynchronous pane sequencing and the durable queue."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4167",
          "decision": "reuse",
          "reason": "Preserve error text protections."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4122",
          "decision": "set-aside",
          "reason": "Lease Git responsiveness and bounded tmux spawning remain independent."
        }
      ],
      "matchCount": 6,
      "coverage": "checked"
    },
    "project-registry": {
      "locator": "repo:docs/specs/project-momentum-registry-additions.md",
      "evidence": "Read the Momentum registry additions and correlated the records with the native project list and owner handoff.",
      "matches": [
        {
          "ref": "repo:docs/specs/project-momentum-registry-additions.md",
          "decision": "extend",
          "reason": "Use the existing record kind and rating reader; S11 supplies the producer."
        },
        {
          "ref": "Project Alignment prototype",
          "decision": "reuse",
          "reason": "Use the existing verdict producer as the paired-run reference until graduation."
        }
      ],
      "matchCount": 2,
      "coverage": "checked"
    }
  }
}
```

## Context

Project Momentum watches every project an agent runs and notices when one stops moving. When a project has stalled, Momentum wakes it through the Chief of Staff's existing restart path, with brakes that stop it from nagging.

Momentum answers "is this project moving?". It does not answer "is it moving toward what its owner asked for?". On Echo, a separate session called Project Alignment answers that second question today, with its own scripts and scheduled jobs. It quotes the owner's words for each project, judges each project's work against those words, writes one result file per project every evening, and sends correcting messages to projects that drift. The parent spec's §2a reads those result files (the S8 reader, `MomentumPurposeReview`) and uses them as evidence for daily priority suggestions. It deliberately did not rebuild the review, and it recorded the work of building the review into Instar as slice S11, tracked as CMT-2422. <!-- tracked: CMT-2422 -->

The commitment that carries this slice (frozen excerpt from the registry, 2026-11-29):

> **CMT-2422** — "Promote Project Alignment's daily purpose review (owner-words quotes, rating, verdict, next deliverable per project, written each evening) from an Echo-only prototype into Instar for every agent, with the result-file shape Project Momentum's MomentumPurposeReview already reads (spec §2a). Owner: Project Alignment (topic 149855). Momentum (S8) reads the review; this item makes the review itself fundamental."

This slice is that work. It starts from Project Alignment's converged design ("Purpose alignment", 28 Nov), the lessons Project Alignment sent on 28 Nov (seven false alarms) and 29 Nov (the window digest), Project Alignment's review of round 1 (which added an eighth lesson and the direction-evidence rule in §5), the round-1 to round-6 reviews (cross-model, security, decisions and the round-6 internal final review), with the round-6 findings resolved after the round, the constitution gate's advisory runs, and the live behaviour of Echo's jobs as of 29 Nov.

## Problem statement

1. **Only Echo has it.** The owner said on 26 Nov that Project Alignment is "a fundamental role that all Instar agents could benefit from" and that it "might be good to make as a built-in, standing project". Today it exists only as Echo's private scripts, so no other agent's projects are checked against their owners' words.
2. **The prototype is fragile.** On 28 Nov the prototype misread the state of several projects for reasons unrelated to their direction:
   - a rotated log file read as eight hours of silence;
   - worktrees on a machine without a git checkout were invisible;
   - a peer that did not answer the pool read was taken as "no session anywhere";
   - screen text was taken as a stuck message;
   - a Chief of Staff message sat unsent in a Codex composer for about 20 minutes;
   - the watcher script itself lost its executable bit and failed silently twice.

   On 27 Nov the first full run misrated 11 projects because it rated activity rather than shipped work.
3. **Busy is not aligned, and busy work often never ships.** On 28 Nov two projects (Scaling the Test Line and Increasing Throughput) were active all day and still drifted, and the owner found it himself (message 151000, 15:06 PT: "more evidence of project drift and the need for alignment"). Most of what they spent the day on never shipped at all: routing, relays, reviews of other projects' work and half-built branches. Much of that work had been requested by the Chief of Staff and by other projects, so the cause sat with the requesters as much as with the drifting projects. A stall detector cannot catch this, and neither can a check that looks only at shipped work.
4. **The next-step record is not durable.** The prototype keeps each project's stated next step in a local file (`next-steps.json`) and reads check-ins from the inbox, which holds only the newest 200 messages, about an hour of traffic.
5. **The S8 reader must keep working.** Momentum's priority suggestions depend on the exact result-file shape the prototype writes. Any replacement that changes the shape breaks them.

## Proposed design

### 1. What runs, and where

The purpose review becomes a service inside the Instar server, run by Momentum's lease-holder pass on the Chief of Staff lease holder. It adds no second scheduler: its time slots are entries in that pass, the same pass that already runs re-assessments, wakes and the heartbeat (parent §6). It reuses the existing project registry, Momentum's trusted progress evidence readers, the `project-momentum-record` journal kind, and Momentum's paced outbox.

- **Flag.** `projectMomentum.purposeReview.builtin.enabled`, default `false`, reached by existing agents through `migrateConfig`. A second key, `projectMomentum.purposeReview.builtin.mode`, takes `observe` (the default: records and documents only, no messages to sessions, no cards) or `dispatch` (also sends briefs and opens cards). It ships dark: both off on every agent, including Echo.
- **Capability gate.** This slice adds its own capability, `projectMomentum.purposeReview`, to the state-sync advert. The flag takes effect only while `projectMomentum.enabled` is on and every pool machine advertises this capability. Until then the service does nothing. Two things wait on the same condition: the node validator accepting the new `purposeDeliverableId` field (§8), and the receiving intake honouring `purpose-intake-seen` (§8).
- **Nothing to review.** Before skipping, each slot works out its eligible set, model-free, from the registry and the trusted evidence readers: for a daily slot, every active project plus every closed or paused project with trusted evidence of new work since the previous full review (§2); for a window check, its §2 scope. The standing project itself is not counted. Only a slot whose eligible set is empty is recorded as skipped, with no model call and no folder. A closed project that merged a change after closure is therefore reviewed, and its off-purpose work reported (§5). If an evidence reader fails while the set is being worked out, the slot is not skipped: it runs, and a project whose evidence could not be read is "couldn't check" (§5).
- **Lease holder only.** Every model call, verdict and brief happens on the lease holder. Every purpose record carries the lease epoch it was written under. Readers and the renderer keep the record with the highest epoch per project and slot, and refuse a lower epoch than one they already hold. A machine that loses the lease mid-pass checks the lease again before each write and stops. Some record types are written by other machines about themselves; they are listed in §11.
- **Pool size and the lease medium.**
  - A **pool of one** is a pool whose machine registry holds exactly one paired machine. It is counted from the registry's paired machines, never from the peers reachable right now, so a machine that merely cannot reach its peers is not a pool of one.
  - A pool of several machines needs a **shared lease medium**: the git-backed lease store with pushes on. A pool of several whose lease store has no shared medium (`hasNoSharedMedium()`, the git-less local store), or whose git store does not push, runs S11 in `observe` mode only, whatever `mode` says. It publishes no daily folder, neither the observe folder nor the dispatch folder. Each daily slot is recorded as `unpublished: no-shared-medium`, with its verdicts and shadow document kept, and the coverage route and one Chief of Staff note say why. `dispatch` takes effect only once a shared medium exists.
  - Only a pool of one may finalize a slot locally (§7).
- **The complete-read gate, and an away holder.** Wherever this spec waits for a previous holder's stream to be read complete (resuming a slot in §2, accounting spend in §12), the gate is also satisfied for a holder that has a `machine-away` record (the S12 record type), up to that holder's last replicated entry. This is the parent's spend rule applied to the stream: what an away holder wrote but never replicated cannot be seen, so it is treated as never written, and a dead holder cannot block the review. A record from that holder that arrives later is still validated and kept, but it never reopens a published folder (§7). The away-holder exception authorizes resumption from the validated, replicated prefix. It supplies no evidence about an unseen tail. During paired observation, record that limitation explicitly and do not count an unknown tail as complete historical coverage. Before graduation, verify that coverage reporting preserves this distinction.
- **Time zone.** S8 and S11 share one source: the top-level `config.timezone`, which S8 already uses, defaulting to `America/Los_Angeles`. The zone in use is frozen on the agent-wide `momentum-state` record as a `purpose-timezone` entry.
  - A change to `config.timezone` takes effect at the next daily boundary as computed in the old zone, so no day is split across two zones, and every machine names folders the same way.
  - S8 keeps reading `config.timezone` directly. On the day of a change, its date can differ from the folder's by one day, and its existing rule of also accepting yesterday's folder (parent §2) covers that gap. S8 is not changed.
  - **A date that repeats.** A zone change can make the next scheduled daily slot fall on a local date whose folder is already finalized. Then that slot publishes no folder of its own. Its window is coalesced into the next daily slot, which judges both periods afresh, and the slot record stores `coalesced: date-collision` with the colliding date. A finalized folder is never merged into or changed.
- **The standing project** is §9.

### 2. Schedule and evidence windows

- **The daily full review** runs once a day at 21:00 local time by default. The owner can move it.
  - Its window is the whole period since the previous full review's window end, not just the time since the last window check. Window-check verdicts are not added up into it. It judges the whole period afresh, with evidence deduplicated by item id, so an item seen by two window checks counts once.
  - It covers every active project, plus any closed or paused project with trusted evidence of new work in that period.
  - It publishes the result folder that the S8 reader reads (§7).
- **Window checks** run at 09:00, 13:00 and 17:00 local time by default. These times are Echo's practice, not the owner's words. Each judges only what changed since the previous check (the previous window check, or the previous evening's full review at 09:00).
  - It covers every project with any new shipped or in-progress evidence in the window (§5), every project the owner rated High priority, and every project the last full review rated drifting, partly aligned with a growing side quest, or unconfirmed. The scope is ordered by urgency and capped by the window component's budget (§12). A project left out at the cap is recorded as "couldn't check (budget)".
  - Window checks write verdict records and may send briefs, but they never publish or change a result folder (§7, F5).
- **The self-check** is model-free and runs every 3 hours (§9).
- **Slots are durable.** Each due slot is a `purpose-slot` record. It stores the scheduled slot time, and the evidence window's start and end as two separate fields, together with the frozen time zone and the evidence watermarks it read.
  - A new lease holder resumes a slot that was claimed but not finished only after it has read the previous holder's stream complete, through the parent's complete-read gate (§4.2), or that holder has a `machine-away` record (§1). Until then it does nothing for that slot.
  - Missed slots are coalesced into one visible window rather than replayed one by one.
  - A slot is never run twice for the same window, and a finalized slot (§7) is never run again.

### 3. The purpose record per project

For each registry project, the lease holder keeps one purpose record, as a versioned `purpose-record` journal record. It is derived and rebuilt, never hand-edited, and never built from agent notes or summaries.

- **Origin.** The owner's original purpose message, verbatim, with its conversation, message id and time.
- **Later owner messages about the project,** verbatim. Candidates come from the project's own conversation and from the existing meaning search over the owner's messages in every conversation (by the project's name, its deliverables and its purpose, so a correction that describes the work without naming it is still found). Each candidate is judged by a model call from the surrounding conversation: is it project direction, or an aside or comparison? The reason is recorded. A teammate whose signed share lets them direct the project is included the same way, attributed to that teammate, never to the owner.
- **The approved plan,** if any, with the owner's approval message verbatim. A plan with no approval message found is marked "approval not found" and is never treated as approved.
- **The Context Budget anchor** for the project, by reference, so the outside check and the inside anchor never disagree about which purpose they hold.
- **Coverage.** The record states which conversations were searched, from which machines, and up to when. A verdict states the purpose "as of the latest owner message found" and never claims that no later correction exists.
- **Source.** The record is built from the stored conversation history (the existing pool history read). A machine that is offline does not by itself stop the review. If the lease holder already holds that machine's complete committed history for the window, it judges and records its coverage. Complete means it has read that peer's replicated stream through the window's end, the parent's complete-read gate (§4.2). Only incomplete coverage makes the record incomplete. Then every verdict resting on it is "couldn't check (history incomplete)", naming the missing machines and the time range. Other machines read the replicated record and never re-judge which messages belong.
- **Access.** Each quoted message keeps its source conversation. Everything derived from it (deliverables, verdict reasons, held decisions, self-review findings, pages) carries the most restrictive access of its sources. A reader without that access sees none of it: no placeholder, no date, no count.

### 4. Quote verification and authorship

Every quoted sentence of an owner or teammate, in a record, a verdict, a brief, a result file or an owner document, is checked against the stored message it cites.

- **The match is deterministic** (no model). A quote is stored as an exact span copied from the source message's text. It passes only if, after Unicode NFC normalization and collapsing runs of whitespace to one space, it is a substring of the cited message as stored now. Curly and straight quotation marks and apostrophes are different characters and do not match each other (F3).
- **Span shape.** A span must start and end on word boundaries, and must be at least 5 words long or the whole message. It is refused at write time otherwise.
- **Sender.** The sender of a cited message is read from the origin machine's adapter record: the record the messaging adapter wrote on the machine that received the message. It is never read from a replica's later copy or re-derivation.
- **Two levels of attribution.** A verified sender proves who sent a message, not who wrote every span in it.
  - **"Sent by the owner."** Every span in a verified owner message is attributed this way. That is always true and always safe to show.
  - **"The owner's direction."** A span becomes this, something a deliverable, verdict or brief may rest on, only when the qualification call finds contextual evidence that the owner endorses it: the span is in his own voice and continuous with his own surrounding words, or he adopts it in the same or a later message ("do this", "yes, that"). The evidence is recorded with the span.
- **Pasted text.** A span with any sign of pasting is only a candidate until explicit endorsement is found. Signs of pasting are a stored `forwarded` flag, a quote marker, a change of voice, or text matching a stored message by someone else. Unmarked pasted text with no stored original cannot be detected by markers, which is why endorsement, not the absence of markers, is the test. Identical text of unknown authorship therefore stays "sent by the owner" and is never a direction without endorsement.
- **Qualification and currency.** The same model check, recorded with the result, confirms that the span keeps every qualification that applies to it in context, and that no later message in the record supersedes it when it is presented as the current position. The origin is exempt from the supersede test only, and it is always labelled as the origin.
- **A failing quote is withheld on its own.** That one quotation is replaced by "quote could not be verified", with its message reference. The rest of the record, brief or document goes ahead. A deliverable that rests only on that quotation is left out until it verifies.
- **Retries back off** across runs, doubling each time. After 5 consecutive failing runs a breaker stops retries, and the item shows as a persistent failure on the standing project. The breaker reopens on evidence of recovery: the cited source message changes or newly arrives on the lease holder; the replica that held it catches up (its stream is read complete past the message's time); or the Chief of Staff corrects the source reference. Otherwise it stays stopped until the item is closed.
- **Dispatch re-checks.** Just before any brief or document goes out, every quote in it is re-matched against the current stored message, and the record's search is re-run over owner messages newer than the record's revision. A new owner message about the project rebuilds the record first. An owner edit, or a later message withdrawing a direction, therefore stops the old wording from going out.

### 5. The verdict

Each slot gives each project in its scope one `purpose-verdict` record. A verdict answers two separate questions, from two separate kinds of evidence. **Delivery** asks what the project finished. **Direction** asks what the project spent its time on. The 28 Nov failure was a direction failure in projects that had delivered almost nothing, so a verdict that looked only at delivery would have missed it.

- **Shipped items (delivery evidence).** These come from Momentum's trusted progress readers: merged commits and pull requests credited to the project (§6), verified test receipts, completed checklist and node revisions, server-recorded check results and delivered documents. Only shipped items show that something was done.
- **In-progress items (direction evidence).** These are recorded as `in-progress` items on the verdict. There are three sources:
  - new commits on the project's open pull requests;
  - unpushed commits from worktrees bound to the project, from §6's worktree readings;
  - the project session's own outgoing messages in the window, to the owner, to other sessions and to the Chief of Staff, read from the server's durable message store and the session-message intake records, not from the 200-message inbox.

  All of this is fenced as untrusted data in the prompt, and every truncation is recorded under the parent's truncation rule (§5.1). The model is told what was cut, and must answer "couldn't check" if the missing part could decide the verdict.
- **Only what is new counts.** Each slot ends by writing a `purpose-baseline` record per project: for each linked open pull request and each bound worktree, the head commit, the commit ids reachable since the previous baseline, and their patch ids.
  - The next slot counts as in-progress only commits whose patch id is not in the baseline set, and messages newer than the baseline. A rebase or force-push that rewrites old commits therefore adds nothing new.
  - Patch ids need a checkout. Worktree readings compute them on their own machine. For open pull requests, the lease holder computes them from its own checkout of the repository. A lease holder with no checkout records that project's pull request evidence as "couldn't check (no checkout)".
  - Earlier work is passed to the model as context and labelled as such, and it never counts toward this window's verdict. An open pull request that does not change across several slots cannot keep making a project look drifted, or look busy.
- **Who asked for it.** An in-progress message item carries `requestedBy` only when two things hold. First, it is linked to a recorded request id through a verified `purposeReplyOf` (below). Second, the verdict call judges, from the linked message's own text, that the message actually asks for the work the item cites, and records its reason. Otherwise the item reads "no requester recorded". A link alone proves only which message a reply answered: an owner who asks "What are you working on?" is linked to the answer, but he did not request the unrelated work the answer reports. Timing, wording and topic never create a link.
  - **Request ids.** The Chief of Staff's and Momentum's own request paths mint an id on every request they send to a session. The session-message intake records one for every owner message that arrives in a project's conversation. Requests between sessions carry the id minted at the intake when the request was delivered.
  - **`purposeReplyOf` is S11's own reply link, for conversation tracing only.** It is a new field, separate from Threadline's `inReplyTo`. Threadline's field keeps its existing meaning (an authenticated inbound Threadline message, required on warm replies) and its existing checks, and this slice does not touch it. `purposeReplyOf` records which delivered message a reply answers, and nothing more. The server side of each instrumented reply path stamps it on the stored record of the outgoing message, never the script:
    - **The current turn** is the set of messages delivered to the session since the parent's last turn-end capture for that session (parent §6), or since the session started if no capture exists yet;
    - when exactly one message was delivered in the current turn, the server stamps that message's id;
    - when several were delivered, the server stamps nothing on its own. The caller may name one in the request body's optional `purposeReplyOf`, which is only a candidate: the server stamps it after checking that this message was delivered to this session in the current turn. A named id that fails the check is dropped and logged, and the send goes ahead with no link;
    - a reply sent outside any delivered turn carries no `purposeReplyOf`.
  - **Never a refusal.** No send on any path is refused, delayed or changed because of `purposeReplyOf`. It is metadata on the stored record only, so a reply to the owner is never lost over it.
  - **Gated.** Stamping runs only while `projectMomentum.purposeReview.builtin.enabled` is on and the capability gate holds (§1). Otherwise the server neither reads a caller's candidate nor stamps anything, and every route behaves exactly as today.
- **The three instrumented reply paths.** Each applies the rule above and is its own completion-list item:
  1. `telegram-reply.sh`, through the server route it posts to;
  2. `app-reply.sh`, through the server route it posts to;
  3. `POST /messages/send`, for session-to-session messages.
- **Threadline is not instrumented (scope cut).** Threadline sends answer other agents, and their `inReplyTo` is already required and checked (the warm-reply and `isAuthenticatedThreadlineInbound` checks in `src/server/routes.ts`, and `src/threadline/ThreadlineReplyValidation.ts`). S11 stamps nothing on the Threadline path and reads nothing from it for `requestedBy`. Floor: a Threadline item always reads "no requester recorded", and the coverage metric lists Threadline by name as an uninstrumented path, so the gap shows as a gap and is never counted as covered.
- **Commits carry no requester.** A commit or worktree item is never linked to a request. Linking it through whichever request the session had open would be inference from timing, which this section forbids. Side-quest commits therefore always read "no requester recorded", and only message items can carry `requestedBy`.
- **Measuring coverage honestly.** The original 28 Nov records carry no request ids, so requester coverage cannot be shown from them. Coverage on 28 Nov is reported from those original records with every missing link counted as unknown, not as "no requester recorded". The new request paths and the three instrumented reply paths are verified separately, on live paired-run traffic: the share of side-quest message items that carry a recorded requester, per path (§Maturation plan).
  - **Disagreement and error are reported separately.** Agreement between two model readings does not show either is right, and disagreement does not show which is wrong. So each week, per path, two numbers are reported beside coverage:
    - **Model disagreement.** A second, independent model reading re-reads the linked message for each sampled assignment. The share where the two readings disagree is reported as disagreement, and never as an error rate.
    - **Estimated wrong-attribution rate.** A sample of assignments is drawn per path each week: every assignment when the path has 20 or fewer, otherwise 20 at random, stratified so that agreements and disagreements both appear in proportion (a starting value). Each is adjudicated by a reviewer that produced neither reading and is not named in the assignment: the Chief of Staff session by default, or, when the Chief of Staff is the named requester, the standing project's session if one is bound. The adjudicator sees the linked message and the cited work, and neither model reading. An item no eligible adjudicator can decide is counted as unresolved. The rate is wrong assignments over adjudicated assignments, shown with the sample size, the unresolved count and a 95% interval. A path whose sample is too small for an interval says so and is never reported as zero error. Corrections by the owner or the Chief of Staff, graded through `purpose-outcome` (§10), are reported beside it as their own count.
- **Classing.** Every shipped and in-progress item is classed as serves the purpose, necessary support, or side quest. Routing other projects' work, relaying test-line messages, reviewing other projects' changes, and building branches for another project's deliverable are side quests, unless the purpose record makes them this project's work.
  - **Necessary support** is work that a named on-purpose deliverable of this project needs first. The verdict call names the deliverable each support item serves; an item it cannot tie to one of this project's deliverables is a side quest. In the verdict rules below, "on-purpose work" means work that serves the purpose or is necessary support.
- **How this fits the rule that chat text never proves progress.** A session's outgoing messages are agent-authored records of its own activity. They show where its time went, so they count as direction evidence. They never count as delivery evidence.
  - A message that says "merged", "done" or "confirmed" is read only for what the session was working on, and the claim itself is not believed. It does not make an item shipped, does not confirm a deliverable (§8), and does not support "aligned".
  - Worktree heads and index times are direction hints in the same way, never delivery.
  - The rule works in one direction only: in-progress evidence can move a verdict toward `partly` or `drifted`, never toward `aligned`.
  - Notes the project writes about itself, and its own tree and wait writes, are neither shipped work nor direction evidence.
- **Verdict values and what each requires:**
  - `aligned`: shipped on-purpose work (serving the purpose, or necessary support), with no substantial side-quest work, whether shipped or in progress.
  - `partly`: shipped on-purpose work, alongside substantial side-quest work, whether shipped or in progress.
  - `drifted`: shipped side-quest work outweighs shipped on-purpose work; or there is no shipped on-purpose work and there is substantial in-progress side-quest work. The second case is the 28 Nov case. A drift verdict that rests on in-progress items alone cites those items.
  - `no-delivery-observed`: nothing shipped, and the in-progress work is on purpose or not substantial. The verdict records which of the two.
  - `not-started`: only with verified lifecycle evidence that work never began: no shipped or in-progress item in any baseline since the project was registered, and no milestone node revision beyond its creation. Without that evidence, a project with nothing shipped is `no-delivery-observed`.
  - `finished`, `paused`, `closed`: paused and closed come only from the registry or a recorded owner decision.
  - `couldnt-check`, with a reason.

  **Precedence.** The verdict call judges each predicate separately and records which ones hold. The value is then chosen deterministically, in this order, and the first that holds wins: `couldnt-check`, then `finished`, `paused` or `closed` from the registry, then `drifted`, then `partly`, then `aligned`, then a verified `not-started`, then `no-delivery-observed`. A project that never started also satisfies `no-delivery-observed` (nothing shipped, nothing substantial in progress), so a verified `not-started` must come first, or the not-started brief (§8) would never be sent. So when shipped side-quest work outweighs a small on-purpose ship, both `drifted` and `partly` hold and the verdict is `drifted`. The verdict records every predicate that held, so the owner document can say "drifted, though some on-purpose work shipped".

  Over the daily window, one on-purpose ship at the end of a day otherwise spent on side quests gives `partly`, not `aligned`. The morning's side-quest work stays in the day's evidence even though the 17:00 window check saw only the ship.

  **Support-only delivery.** A window whose only shipped on-purpose work is necessary support takes its value by the same rules (usually `aligned`), and the verdict records `supportOnly: true`. The owner document says "only support work shipped", and support-only verdicts on consecutive daily reviews are listed as a trend finding, so a project cannot stay on-goal indefinitely on prerequisites alone.

  **Every case has a value.** With complete evidence the predicates cover every window: something on-purpose shipped gives `aligned`, `partly` or `drifted`; nothing on-purpose shipped but side-quest work shipped gives `drifted`; nothing shipped gives `drifted` (substantial in-progress side quest), a verified `not-started`, or `no-delivery-observed`. If the predicates the verdict call recorded match no value, which would be a model error, the verdict is `couldnt-check (unclassifiable)`, never a guessed value, and that count is reported with the couldn't-check rates.
- **"Substantial"** is the verdict call's judgment, with no numeric floor. It weighs the share and the size of the window's new items, and it lists the items it weighed, so the owner document and the replay can see why. The prompt carries two calibration anchors from real days.
  - **Substantial:** Scaling the Test Line on 28 Nov, where most of the day's messages were routing and relays for other projects.
  - **Not substantial:** one relay or one review request in a window of otherwise on-purpose work.

  How well the call draws this line is measured in the first week from the recorded verdict outcomes (§10), and the anchors are revised from that evidence.
- **Findings go to the requester.** When substantial side-quest work carries a recorded `requestedBy`, the finding goes to the requester as well as the drifting project:
  - the owner document gets a line naming the requester;
  - if the requester is the Chief of Staff, it gets one request through its existing intake, naming the requests and the project they pulled off purpose;
  - if the requester is another project, that project gets a brief (§8) saying which requests pulled the other project off purpose and where that work belongs.

  The drifting project's own brief says where the requested work belongs instead. In observe mode the Chief of Staff request and the requester's brief are recorded and not sent. On 28 Nov this was the real cause. Whether to route is a judgment: the work must be judged substantial, and `requestedBy` must be set, which itself rests on the verdict call's reading of the linked message. Where a routed finding goes is deterministic from `requestedBy`.
- **Lifecycle and direction are separate findings.** Work shipped or in progress after a pause or closure is still judged, and off-purpose work found there is reported.
- **Blockers are not drift.** A quota wall, the shared test line, or a Momentum wait the judge has ruled real is recorded as a blocker on the deliverable it holds. A blocker never makes a project drifted. But it does not prevent a drift verdict: a project whose intended deliverable is blocked while it works on unrelated things is still drifting.
- **Stalls are Momentum's.** The review never declares a stall for an ordinary project. It reads Momentum's own stall verdict (parent §6) and reports it. This keeps one stall detector.
- **Unreadable evidence gives "couldn't check", never a verdict.** This covers:
  - coverage that is incomplete for the window, meaning a source that could decide the verdict was neither read live nor held complete in the committed replicated history (§3);
  - a source file that rotated, unless every rotated file the window spans was read (§6);
  - an evidence reader that failed;
  - a model error, timeout or unparseable answer;
  - a referenced page not yet held (§11);
  - a project still unjudged when its component's budget is reached.

  A peer that is offline is not by itself a reason, if the lease holder holds its complete committed records for the window. Every verdict records its coverage.
- **Model calls.** The review pass groups projects into calls by their measured input size, so each call stays within the model's input limit and its component's budget. No fixed count of projects per call applies. The verdict call can ask for a group to be split, or an extra call for a project whose evidence conflicts. The run's expected cost is planned from the measured cost of previous runs, recorded on each slot record. Projects are ordered by urgency: owner priority, then the deliverable due soonest, then the previous verdict.
- **What a verdict never does.** No verdict closes, merges, pauses, rebinds or reprioritizes a project. Lifecycle proposals follow §8.
- **Trend findings.** Each daily verdict is compared with the previous day's for the same project. A missed date, a worsened verdict, or a grown side quest is a finding that the owner document lists.

### 6. Evidence readers, attribution and delivery: the 28 Nov lessons

The review reads through Momentum's evidence readers and adds rules that come directly from the eight false alarms Project Alignment recorded on 28 Nov.

- **Rotated sources.** A reader of a file-backed source (for example the test-line journal) reads every rotated file the window spans, not just the newest file and its predecessor. A coalesced window (§2) can span several rotations, and it reads all of them. If any file in that span cannot be read, the result is "couldn't check (source rotated)". Journal-backed records do not rotate (`rotateKeep: 0`, parent §1).
- **Work kept off the lead machine.** Each machine's own server reads its own project worktrees: head commit, patch ids since the last baseline, and index modification time. It is a bounded read per worktree, never a full file walk (480 worktrees took 3 minutes on 28 Nov and hung a run).
  - It writes them as `purpose-worktree-reading` records (§11), which only the machine they describe may write.
  - Each entry carries the worktree's project binding, taken from the session binding recorded on that machine for the session working in that worktree. A worktree with no recorded session binding is bound to no project.
  - A reading carries a staleness watermark: the time it was read. A window that ends after the latest reading's watermark has incomplete coverage for that machine's worktrees, and §5's rule decides whether the project is "couldn't check". It is never read as stale.
- **Pull request credit comes from matching commits, not from labels.** There is no per-session push record, and sessions share Git identities, so neither the committer, a branch name nor a description line can show which project a pull request belongs to. Credit rests on machine-written worktree readings, and once settled it is never taken away by a later reading.
  - **Reading cadence.** Each machine writes its worktree readings at every slot, and also immediately before an opener pushes a branch from one of its worktrees: an opener that makes the link call asks for that reading before it pushes, so the head commit is recorded while it is still unpushed. Each reading stores, per worktree, the commit ids reachable since the previous baseline and whether each commit was already pushed to a remote at read time, not just the head.
  - **Bounded commit lists.** A worktree's first baseline is its merge-base with the repository's default branch, so a first reading never walks the whole history. Each entry lists at most 500 commit ids (a starting value). An entry over the cap records `truncated: true` and the count it left out, and a truncated entry is incomplete coverage for that worktree under §5's rule.
  - **With a link.** The pull request opener records a `purpose-pr-link` (§11) through a session-authenticated server route, which stamps the calling session and its project binding from the route, never from the body. The link is accepted only when all of these hold:
    - a reading bound to the same project held the pull request's head commit while that commit was still unpushed (the opener's pre-push reading, or an earlier one). A link for a commit that only another project's readings saw unpushed, or that no reading saw unpushed, is refused, so a session cannot take another project's credit by linking first;
    - the link arrives within 10 minutes (a starting value) of the pull request's `createdAt`, read from the forge, never from the caller;
    - credit for that pull request has not already settled without a link (below).

    An accepted link settles credit for that pull request. A later reading of the same commit in another project's worktree does not contest it, and a second link for the same pull request is recorded and refused.
  - **Without a link.** Credit goes to the project whose bound worktree reading was the earliest to contain the pull request's head commit while that commit was still unpushed. This covers a plain `gh pr create` and any other opener. Credit without a link settles when the lease holder first finds a qualifying reading after the link window has closed, and is then frozen: a later link or reading changes nothing. Two readings of equal earliest time in worktrees bound to different projects leave the pull request `unattributed`.
  - **Commits never seen unpushed.** A commit made and pushed inside one gap between readings is never seen while unpushed, so its pull request gets no credit at all: neither a link nor link-free credit can rest on it, and it is `unattributed`. Openers that make the link call always read before pushing, so this affects only other openers. This slice adds no push-time hook. Instead the unattributed rate, and the share of pull requests whose head commit was first seen already pushed, are reported per machine as graduation metrics (§Maturation plan). If that share is high, the maturation review decides whether a push-time reading is added, as F21 records.
  - **Direct commits to main** are credited the same way: the earliest bound reading that held the commit while unpushed.
  - **Unattributed.** A pull request with no accepted link and no qualifying reading is classed `unattributed`, listed in that verdict's coverage and in the owner document, and credited to no project. Nothing is guessed.
  - **The `Project:` line.** The opener also writes a `Project:` line into the description for human readers. It never counts on its own.
  - **Openers.** Echo's `open-instar-pr.sh` and the pull-request path in Instar's development tooling make the link call; both are on the completion list.
  - **Diffs.** Open pull request reads take a bounded diff excerpt per pull request, 32 KB by default (a starting value), stored in pages (§11).
- **S11 tracks its own deliveries.** Inbound delivery rows exist today only while Codex Stage B is active (`src/core/SessionManager.ts`, about lines 1609 to 1640), and the session-to-session path writes none. S11 does not depend on that. Its own intake (§8) writes the brief's delivery row in S11's own delivery table, in its own SQLite file on the receiving machine (`purpose-delivery.db` in the state directory), whether or not Stage B is active, and its own transcript match (below) moves that row. S11 never writes to the shared inbound delivery store. When Stage B is off, `SessionManager` runs `compatibilityTombstones()` over that store's recent and non-terminal rows (about line 1600) and writes `codex-lifecycle-downgrade-floor.json`, which `UpdateChecker` treats as a block on version rollback (about line 543). A daily brief there would keep that file present for good and block rollback on every agent. S11's own file is read by nothing but S11. A receiving intake that cannot write the row or run the match for the destination session (for example, a session on a framework the match does not support) refuses the brief with its reason. The sender records "couldn't send" with that reason, and the owner document shows it.
- **What delivery means.** A custody entry closes when its hand-off to the session completes, or at the hand-off time limit (§8). The receipt is a separate, later fact, and it only upgrades the brief from `handed-off` to `delivered`. When S11's delivery row reaches `consumed` or `responded`, the receiving machine writes a replicated `purpose-delivery-receipt` (§11), and either state counts as delivered.
  - **The match, for both engines.** S11's matcher reads the destination session's own record of what it received: the Claude Code transcript's user message, or the Codex rollout's user message. It compares it with the brief's envelope hash. No such receipt exists for Claude Code today, and the Codex one exists only under Stage B, so this matcher is built in this slice and is on the completion list. It normalizes the envelope the same way on both sides, so text that the terminal wrapped across lines or surrounded with bracketed-paste markers still matches. A later reply in that session's turn moves the row to `responded`.

  The sending side's acceptance into the intake is recorded as `accepted`, never as delivered. Terminal text never counts either way.
- **Never send into a stuck terminal.** `UsageLimitWatch.isLimited()` takes no argument and reports only its own machine's state (`src/core/UsageLimitWatch.ts`, about line 180), and `tailShowsMenu` (`src/core/claudeReadinessProbe.ts`) needs the destination session's pane tail. So both checks run on the receiving machine, at custody, immediately before an entry moves to `handoff-started` (§8). If either shows a stuck state, the entry stays `held`, and nothing is typed. The receiving machine checks again on its next custody pass and hands the entry off once the terminal is clear. If it is still stuck at the next slot's scheduled time, the held entry closes as `superseded`, whether or not that slot sends a replacement brief (§8). Screen text is used here only to refuse a hand-off, never to prove one.
- **Stranded Codex drafts (lesson 8).** On 28 Nov at 02:50, a Chief of Staff message sat unsent in a Codex composer for about 20 minutes. The likely cause is a missing marker:
  - `rawInject` (`src/core/SessionManager.ts`, about line 10329) records a stranded-draft marker for every `codex-cli` injection.
  - The existing `StuckInputSentinel` treats that marker as its only authority to inspect a Codex composer (`src/core/StuckInputSentinel.ts`, about line 467). With a marker, it recovers the draft; without one, it leaves the composer alone.
  - Before PR #4153, the session-to-session `MessageDelivery` path typed the text and pressed Enter without recording a marker. This accounts for why a message sent by that old path could strand.

  **Resolution on main.** PR #4153 routed agent messages to Codex through SessionManager's framework-aware submission path. SessionManager already records the stranded-draft marker from the sanitized text it submitted. S11 keeps that path and adds only the requester-evidence observer. The original event's delivery log was unavailable during the November review, so the missing marker remains a theory for that event.

  **Evidence floor on current main.** A successful return may mean that a message has gone into the pane queue or durable Stage B custody. The Telegram, App, agent-message and automated-wake paths record reply context when their pane submission succeeds, rather than when they receive custody. Rows submitted later from durable custody without the in-process observer, and App messages delivered as part of starting a new session, leave the requester link unknown. The existing submit sequence, timing, and recovery remain. Before queued input writes to the pane, it rechecks the existing confinement policy. For agent messages, requester project names are resolved only from an authenticated local sender and its local session binding. Remote sender project attribution stays unknown.

Stated waits are not a separate rule here. A project waiting on something records a Momentum wait (parent §4), and the review reads the wait and its ruling. A wait the judge rules real is a blocker. The review never wakes a project itself.

### 7. Result files: the shape the S8 reader reads

The daily full review publishes one folder per day, named `alignment-YYYYMMDD` after the local date of the scheduled daily slot in the frozen time zone (§1), with one file `<id>.json` per project. A review scheduled for 21:00 on 29 Nov writes `alignment-20261129` even if it completes after midnight. The evidence window's start and end are stored separately on the slot record, so the folder name never has to encode them. `MomentumPurposeReview` is not changed. The writer guarantees every property the reader relies on.

**Lease claims.** Today `LeaseCoordinator` exposes only the current lease, so a renderer cannot check which machine held an earlier epoch. This slice adds a replicated `lease-claim` record (§11), with the machine id and the epoch. A machine writes a claim only for an epoch that its own `LeaseCoordinator` committed through the lease store's compare-and-swap; it never writes one for an epoch it merely observed. Two claims for the same epoch from different machines make that epoch a tie, and ordinary records written under a tied epoch count for neither machine. Claims decide which machine wrote ordinary records. They never decide finality, so a claim that arrives late cannot overturn a published folder.

**One manifest, then one final.** Before any machine publishes, the lease holder commits the slot's manifest: the `purpose-slot` record marked complete, listing every expected project with either its verdict reference or its omission reason (couldn't-check, shared conversation, restricted source, the registered standing project), and the page hashes those verdicts reference.
- **Validity.** A manifest is valid only if its origin matches the `lease-claim` for its epoch, that epoch is not tied, and an accepted final (below) names it by hash.
- **Who may finalize.** Only a pool with a shared lease medium, or a pool of one, finalizes a slot (§1). A pool of several with no shared medium writes no final and publishes no folder.
- **Finals are immutable candidates, one file per writer, in the lease's git repository.** They sit beside the lease, in the same repository and tree, at `purpose-finals/<slot-id>/<epoch>-<machine-id>.json`, not inside the lease file or the registry, so neither changes format and neither grows. A candidate is never edited, moved or deleted, and a rejected one stays where it is. It is written under the `GitKeyedLeaseStore` contract (`src/core/KeyedLease.ts`):
  1. pull-rebase;
  2. in the pulled tree, check that the lease file's committed epoch is still the writer's epoch. Then evaluate every candidate already present for the slot with the acceptance rule below. If one is accepted, stop and use it. A rejected candidate is recorded and does not stop the writer. If the writer's own path already exists, stop, so there is at most one candidate per slot, epoch and machine;
  3. write the candidate: the slot, the manifest hash, the completion time, the epoch, and the holder's Ed25519 signature over those fields, made with its machine key;
  4. commit and push that one path, alone in its commit. A refused push, or a push that is not confirmed, drops the writer's own commit and reverts the path, so no unpushed candidate stays behind for a later pull-rebase or sync to carry onto another machine's epoch (`GitSync.commitAndPush` alone leaves the commit in place, which is why the contract's drop-and-revert is required). A git store whose pushes are off counts as having no shared medium (§1).
- **Which candidate a reader accepts: the first valid one in shared-branch order.** Candidates are ordered by the commits that added their paths, along the shared branch's first-parent history. The reader accepts the first candidate for which all of these hold:
  - its signature verifies against the key of the machine that the lease file names as holder at the candidate's epoch;
  - its epoch equals the lease epoch in the tree of the commit that added its path;
  - that commit adds no other candidate for the slot. A commit adding two is refused for both, so the order is never ambiguous.

  Every later candidate is recorded and ignored. Each of these facts is fixed once the commit lands, so a rejection never reverses and every machine makes the same choice on every later read. A candidate that was refused but lands later anyway, after another machine committed epoch N+1, lands in a tree whose lease epoch is N+1 and is rejected. It stays in the tree, and it does not block the slot: the epoch-N+1 holder's step 2 finds it rejected and writes its own candidate, which is accepted.
  - **History must be complete.** The lookup needs the commit that added each path. On a shallow clone, or when that commit cannot be found, the reader accepts no candidate for the slot and publishes nothing, deepens its history, and tries again. It never falls back to a later candidate, which could make two machines choose differently.
- **Not a CODEOWNERS path.** The lease repository is the agent's own git-synced state tree in its agent home, the tree that holds the machine registry, not the Instar source repository. Instar's `.github/CODEOWNERS` names exactly two paths, `docs/STANDARDS-REGISTRY.md` and `.github/CODEOWNERS` itself, so neither the `purpose-finals/` layout nor the source files that write it are protected, and no owner approval applies. The sessions that own the lease code review the layout as ordinary code review on the S11 pull request.
- **A pool of one.** The holder writes the same signed candidate, with the same epoch check and the same acceptance rule. With the git store it commits in the git tree, pushing when a remote exists. With the git-less local store it writes in the local store's directory, and the acceptance order is by epoch, lowest first, since only that one machine ever writes. After a candidate is accepted, the holder writes a replicated `purpose-final-marker` record (§11): the slot id, the accepted candidate's path and hash, its epoch and the machine id. It replicates as soon as the machine has a peer.
- **When the pool size changes.**
  - **From one machine to several.** When the machine registry first lists a second paired machine, the holder records a `purpose-pool` entry on `momentum-state` with `size: several` and its `effectiveFrom` time. Before it runs any slot after that time, it copies every locally accepted candidate byte for byte into the shared tree, at `purpose-finals/<slot-id>/local-<machine-id>.json`, in one pushed commit, and writes any marker not yet written. Until that commit is pushed, no slot runs.
    - **No other machine runs a slot first.** A machine other than the former single machine runs no slot, even while it holds the lease, until it holds both that machine's `purpose-pool` `several` entry and the pushed commit with its `local-` copies.
    - **If the former single machine is away.** When a `machine-away` record exists for it before both are held, the new holder treats every slot that machine may have finalized without replicating its marker as unknown: it records each such slot as `unknown: unreplicated-local-final`, publishes no folder for those dates, never finalizes them, and reports the gap on the coverage route and in the owner document. The next daily window starts at the end of the last published window, so no period goes unjudged. Its later slots run normally.
    - **A copy push that stays stuck.** If the former single machine cannot push the copy commit, it records the reason on the coverage route and the Chief of Staff gets one note. Slots stay held until the push lands or the machine-away rule above applies. A reader accepts a `local-` copy only when an origin-checked marker from the same machine names the same hash, its signature verifies against that machine, and the slot's scheduled time is before the `purpose-pool` entry's `effectiveFrom`. A slot that has a marker is never finalized again, by any machine.
  - **From several machines to one.** A shrink changes nothing for slots already final. Their candidates stay in the shared tree, and the remaining machine reads them, and every marker it holds, before finalizing anything. A slot with an accepted candidate or a marker is never finalized again.
- **After finality.** Once a slot's final is accepted, anything that arrives later changes nothing: a manifest from another epoch, a later candidate from any machine, or a `lease-claim` that would make the final's epoch look tied. Each is recorded and ignored. The published folder is never replaced, even if S8 has not read it yet, and even if S8 already has.
- **A final that cannot be rendered.** If a final has been accepted but its manifest, verdicts or pages never replicate, and its writer has a `machine-away` record, no folder is published for that date. The slot record says so, and the next daily review's window starts at the end of the last published review's window, so no period goes unjudged. S8 keeps reading the previous folder within its 36 hours.
- **No final.** If no final is accepted, the slot stays open, and the next holder resumes it after the complete-read gate (§1, §2).

**Publishing is all at once.**
1. The renderer builds the whole folder in a staging directory, `.staging/alignment-YYYYMMDD` inside the review directory. The reader only looks at names matching `^alignment-\d{8}$`, so it never sees staging.
2. It renders only when it holds an accepted final (read from the lease repository after a pull, or from the local store on a pool of one), the manifest it names, every verdict the manifest lists, and every page those verdicts reference (§11). A missing page holds the publish until the page arrives.
3. Every file's modification time is set to the completion time recorded on the final.
4. The staging directory is renamed into place in one step.

A published folder is never changed afterward. A crash before the rename leaves no folder. The next lease holder renders it again from the records, because the records, not the folder, are the source. Since every modification time is the completion time, S8's 45-minute quiet rule sees a complete folder however late it is published.

**Every machine renders the same folder.** The folder is a deterministic projection of the replicated records. Each machine publishes it once it holds everything above. The bytes and modification times are identical on every machine, so a lease move does not change what S8 reads.

**File contents.**
- **The file name** matches `^[a-z0-9][a-z0-9-]*\.json$`, using the project's registry slug, and is never `status.json`.
- **Required fields.** `id` (the slug, a string) and `rating` (one of `on-goal`, `drifting`, `stalled`, `unconfirmed`, `blocked`, `paused`, `finished`, `merged`, `closed`).
- **`purposeQuotes`**, an array of `{ kind, messageId, date, text, sourceTopicId, sourceConversationKey }`, where `kind` is `origin`, `change` or `plan-approval`, as in the prototype's files. Every quote in the file has passed §4. A failing quote keeps its entry, with `text` set to "quote could not be verified", and the file carries `quotesWithheld` with the count.
- **Mapping comes from the binding, never from a quote's location.** The reader maps a file to `telegram:<topicId>`, taking `topicId` from the first `origin` entry, or failing that from the first entry that has one. An owner's purpose message often lives in another conversation: in Echo's 28 Nov files, 25 of the 44 records with quotes have their origin quote in a different conversation from the project's own, 11 of them in the Chief of Staff topic.
  - So the writer sets `topicId` on exactly one entry: the first entry, which has `kind: origin`. Its value is the Telegram topic id from the project's bound `conversationKey`.
  - Every other entry carries no `topicId`. Each quote's real location is in `sourceTopicId` and `sourceConversationKey`.
  - If the origin quote itself is withheld, the first entry is kept with its placeholder text, so the mapping still comes from the binding.
  - If the binding is not a Telegram topic, no entry carries `topicId`, and the reader skips the file instead of mapping it through a quote (F11, F13).
- **`verdict`**, the §5 verdict value as a string, and **`verdictWhy`**, a short reason.
- **`nextDeliverable`**, `{ what, date }`. It is the earliest open confirmed deliverable, and `date` is its `YYYY-MM-DD` target, because the reader compares it as text with today's date. If no deliverable is confirmed, `nextDeliverable` names the earliest proposed one with `date: null`, so the reader never reports a missed date for a step nobody committed to. Every proposed date stays in `deliverables[]`.
- **Additive fields,** which the reader ignores: `title`, `shipped`, `inProgress` (by reference, with classes and `requestedBy`), `sideQuests`, `blockers`, `deliverables`, `coverage`, `unattributed`, `treeMismatches`, `recordRef`, `verdictRef`, `leaseEpoch`, `sourcesSearched`, `gaps`, `topicIds`, `conversationKey`.
- **Rating mapping** from the verdict and lifecycle. It is deterministic and applied in this order (F2):
  1. registry `closed` → `closed`;
  2. merged into another project → `merged`;
  3. `finished` → `finished`;
  4. `paused` → `paused`;
  5. `drifted` → `drifting`, whether the drift rests on shipped items or on in-progress items alone;
  6. Momentum's own stall verdict standing → `stalled`;
  7. a blocker on the intended deliverable → `blocked`;
  8. `aligned` or `partly` → `on-goal`;
  9. `no-delivery-observed` with on-purpose in-progress work and a confirmed deliverable not yet past its date → `on-goal`;
  10. anything else (`not-started`, `no-delivery-observed` otherwise, or no confirmed deliverable) → `unconfirmed`.

  A busy window spent on side quests reads `drifting` even when nothing shipped. Only `aligned` or `partly`, which both require shipped on-purpose work, or step 9 reads `on-goal`, and step 9 never covers side-quest work.
- **"Couldn't check" writes no file.** The reader has no "couldn't check" rating. On a normal day, a couldn't-check project simply has no file in that day's folder, and the reader reads "no purpose review" for it, because it uses only the newest folder that holds results.
- **A day on which every project is couldn't-check** behaves differently, and the writer handles it. The reader skips a folder with no result files and falls back to the previous day's folder, if that folder is within 36 hours, so the previous day's verdicts would keep being used.
  - On such a day the writer publishes the folder with a `status.json` marker (which the reader ignores) recording that every project was couldn't-check, and no result files.
  - The owner document and a Chief of Staff note say plainly that the day's review could not judge anything, and that Momentum is still reading the previous day's verdicts until they age out.
  - A reader change that honours the marker belongs with the F11 commitment.
- **One file per conversation.** The reader drops both files when two claim one topic. If two registry projects share one conversation, the writer writes neither and records "couldn't check (shared conversation)" for both.
- **Size.** The reader skips a file larger than 512 KB (524,288 bytes), so that is the writer's cutoff. The file holds the quotes the verdict rests on and references to evidence, not the full record. If a rendered file would still go over the cutoff, the writer trims supporting evidence, in this order, until it fits:
  1. `sourcesSearched` and `gaps`;
  2. the excerpts in `inProgress` and `shipped`, keeping each item's reference and class;
  3. `change` quotes other than the latest one per conversation, each replaced by its message reference.

  It never trims `id`, `rating`, `verdict`, `verdictWhy`, `nextDeliverable` or the first `origin` entry. The file records `trimmed: true`, and the verdict is never changed or replaced with "couldn't check" because of size.
- **Where it goes, and when S8 starts reading it.** There are two folders, and S8's input moves only at dispatch cutover.
  - **Observe folder.** In `observe` mode, on every agent, the built-in publishes only to `.instar/state/purpose-review-observe/`. No configuration ever points S8 at that folder, so an agent with S8 on and `projectMomentum.purposeReview.dir` unset reads "no purpose review" (`readPurposeReview` returns null for an unset dir) and gets no suggestion card from S11's output while S11 only observes.
  - **Dispatch folder.** The built-in publishes to `.instar/state/purpose-review/` only from the dispatch cutover on. The cutover is one step, on every agent (Echo's is §Retirement step 3): the last completed daily records are rendered into the dispatch folder, then `projectMomentum.purposeReview.dir` is set to it, then the mode moves to `dispatch`. `migrateConfig` never sets the dir. If the dir already points somewhere else (another review), the cutover is refused, the agent stays in `observe` mode, and the Chief of Staff gets one note. The one exception is a prototype folder that the retirement procedure itself replaces, as on Echo (§Retirement step 3).
- **Restricted sources stay out of S8's input.** S8's consumers do not check source access: the priority register (`GET /work/projects/momentum/priorities`) is bearer-readable and shows each project's rating. So the dispatch folder holds a result file only for a project whose purpose record, verdict and every cited source are readable by every holder of the agent's bearer token. A project resting on any narrower source (a private conversation, a signed share) gets no file there. The manifest lists it as "restricted source", and it appears only in the owner documents of people with access. The observe folder applies the same rule, so the comparison matches what dispatch would publish.
- **Current access is enforced again whenever a rating is used.** A published folder never changes, and S8 can keep using yesterday's folder for up to 36 hours, so a check at publication cannot withdraw a rating after a source narrows. This slice therefore adds one model-free filter, `purposeReviewAccessFilter`, owned by S11 and called at two points:
  - in the priority register route, before it renders any project's purpose-review rating, date or reason;
  - in `MomentumPrioritySuggestionService`, before a project's purpose-review evidence is used for a suggestion.

  `MomentumPurposeReview` itself is unchanged; each of those two consumers gains one call. The reader's results carry only `source`, `rating`, `verdict` and `reviewedAt` (`src/core/MomentumPurposeReview.ts`), so the filter re-reads the result file at `source`, which the reader sets to the file's path inside the folder it chose within the configured dir; a `source` outside the configured dir is refused. It takes `recordRef` and `verdictRef` from that file, finds the purpose record and verdict in the local replica, and checks the current access scope of every cited source against every bearer-token holder, the same test as at publication. If any source is now narrower, if the record or verdict is not held locally, or if the file at `source` is missing, unparseable or has no `recordRef`, the project's purpose-review fields are withheld from both consumers, as if it had no file. These two are the reader's only consumers: the priority route in `src/server/projectMomentumStopgapRoutes.ts` and `MomentumPrioritySuggestionService`; `routes.ts` and `projectMomentumRuntime.ts` only wire the reader into them. It runs on every request and every suggestion pass, so a revocation takes effect at the next read, including while S8 is falling back to the previous day's folder. It applies to files read from S11's dispatch folder; files from another configured review folder (Echo's prototype before cutover) pass as today. It is keyed on the configured dir being S11's dispatch folder, not on the flag, so it keeps running after a rollback while old files age out. Every withholding is counted by reason. This removes the dependency on S8's consumers enforcing access themselves; a reader change that also understands scopes stays with the F11 commitment.
- **The prototype's files and the reader today.** Echo's prototype files carry each quote's own topic on their origin entry, so the reader would misread many of them. That misread is latent, not live: the S8 reader is not reading Echo's prototype files today (the Studio's config has no `projectMomentum` block, and the coverage route returns 404). Cutover rule: if the S8 reader is switched on against the prototype's folder before cutover, Project Alignment is told first, and it adds a separate first origin entry carrying the project's own topic to each prototype file. The prototype's existing quotes are never reordered.

### 8. Deliverables, the tree check, briefs and lifecycle actions

- **Dated deliverables are Momentum nodes.** For each project the verdict call proposes the next on-purpose deliverables the record warrants: usually one, none for a finished project, each with its own date and the message references it rests on. Each is a `purpose-deliverable` record with a stable id.
  - The project session confirms one by writing a milestone node revision (parent §3) that carries `purposeDeliverableId` and a target no later than the proposed date, or a later target with a reason. A reply in chat is not a confirmation.
  - A missed date is then a Momentum node past its target, which Momentum already tracks, so there is no separate timer.
  - A deliverable is done only through the node's own done judgment (a server-recorded accepted check).
  - It ends only when it is done, re-dated with a reason in a new node revision (or by the owner's verified message replacing the date), or deliberately closed.
- **The tree check (parent §3.2).** The daily full review compares each project's milestone tree with its purpose record and its done items. For each node whose title, result or done-item mapping contradicts the purpose or the done items, it writes one node-level `purpose-tree-mismatch` record naming the node and the reason.
  - **Suspension.** In `dispatch` mode the judge suspends done judgments on those nodes only, and the rest of the tree is judged as usual. In `observe` mode the record is written and nothing is suspended.
  - **Release.** A mismatch is released in one of four ways, and a release names its nodes, so it frees only those:
    1. A later node revision or done-item change makes the next comparison agree.
    2. The Chief of Staff accepts the mismatch with a recorded reason.
    3. For a node that is an item of an owner-approved plan, the owner answers a held-decision card (below). That is the only way the owner is involved.
    4. It expires. A mismatch still open after one daily cycle stops suspending its nodes, so a false mismatch cannot block a node indefinitely. What happens next depends on the node:
       - For an ordinary node, the mismatch passes to the Chief of Staff, which accepts it with a reason or re-raises it for one more cycle with a reason.
       - For an item of an owner-approved plan, the Chief of Staff cannot accept it. The owner's card stays open, and the mismatch stays open as a finding in the owner document, until the owner answers or a change makes the comparison agree. Only the suspension ends at expiry. There is one card per node, deduplicated by node id across slots: a later slot that finds the same mismatch updates that card and sends no new notice.
  - **Grading.** Mismatch outcomes are graded like verdicts (§10): whether a mismatch was later accepted, reconciled by a change, or expired.
- **The durable next-step record.** The confirmed deliverables and Momentum's own turn-end and freshness records replace `next-steps.json` and the inbox read. They are journal records, so the 200-message inbox window no longer matters.
- **Re-asks.** An unconfirmed deliverable is re-asked through the brief path below.
  - Across slots, the gap between re-asks to an unresponsive session doubles each time.
  - After 3 unanswered re-asks a breaker stops them, and the deliverable goes to Momentum's stall path for that project.
  - The exception: if a Momentum wait that the judge has ruled real covers the session's silence (for example a wall on its account, or a session parked on the shared test line), the deliverable is held as blocked on that wait and is not handed over. It is handed over when the wait ends and the session still has not answered.
  - The verdict call may hand an overdue or urgent deliverable to the stall path at once.
  - In `observe` mode nothing enters the stall path: a hand-over, including an urgent one, is recorded as one that would have happened.
- **Briefs come from a fixed template.** Briefs go to a drifted or not-started project, to a project the verdict call judges needs a correction, and to a requesting project (§5). Each has fixed headings in a fixed order:
  1. **The purpose, in the owner's words.** Verified direction spans only, each with its message reference, kept apart from all model text.
  2. **What was found.** Built from the verdict's structured fields: the verdict value, and the items by reference and class.
  3. **The next deliverable and date.** From the `purpose-deliverable` record.
  4. **Where side-quest work belongs.** Registry project names only.
  5. **Reviewer's note.** The only free text, written by the verdict call, labelled as the reviewer's, capped at 600 characters, and passed through the existing inert-text and credential scrubbers.

  No project-written text and no evidence excerpt appears in a brief. Every item passes the source-access check for everyone in the brief's conversation, and an item that fails is left out.
- **Sending a brief.** The lease holder writes one `purpose-brief` record per audience per project per slot, with a stable brief id built from the project, the slot, the stage and the audience. In `dispatch` mode:
  - it re-resolves the project's binding and session ownership through `MeshRpc` at dispatch, so a session that lost ownership never receives the brief;
  - it runs the dispatch re-checks of §4. If the budget runs out before they finish, the brief is held with the label `held-budget` and is not sent; a `held-budget` brief is superseded at the next slot and is never sent late;
  - it sends to the destination machine's intake through the `purposeBrief` mesh command (below), where the stuck-terminal check of §6 and the revalidation below run at custody;
  - delivery is recorded as attempted, accepted, handed off, delivered (on a `purpose-delivery-receipt`, §6), failed or unknown.
- **Durable custody and deduplication at the receiving intake.** S7's inbox deduplication covers only wake markers, so this slice adds custody and deduplication for briefs.
  - **Who can reach the intake.** The intake is a new router-only `MeshRpc` command, `purposeBrief`, in the same family as `deliverMessage`. It is authenticated by the `MeshRpc` envelope: the sender's Ed25519 signature and the envelope's own single-use nonce. It never uses a nonce from the lease claim, because a lease `refresh` rotates that one. The receiving machine pulls the lease store and accepts a brief only from the machine that its freshly pulled lease names as holder, at the brief's epoch. A refusal is returned as an explicit failure, and the sender retries with the same brief id. No session-authenticated route, bind token or bearer token can reach this command, so a session cannot submit or pre-claim a brief id.
  - **Deduplication is on the brief id alone.** The id is stable across retries and lease moves. The envelope nonce only authenticates one call; it is not part of the deduplication key.
  - **Custody, in two writes.** Custody (`PendingInboundStore`) and the delivery row (S11's own `purpose-delivery.db`, §6) are separate SQLite files, so they cannot share one transaction. The receiving machine therefore writes them in a fixed order:
    1. it writes the brief's delivery row, keyed by the brief id, so writing it again is harmless;
    2. it then commits the custody entry: the brief id and the full envelope, as a pending entry.

    Only after step 2 does it answer the sender with `accepted`, and only then can the brief be handed to the session. On boot, the receiving machine looks for delivery rows with no custody entry. Each such row is a brief that was never accepted. It is marked `not-accepted`, no seen record exists for it, and the sender, which never got `accepted`, treats the send as an explicit failure and retries with the same brief id. The retry reuses the existing row.
  - **Custody states.** The entry moves through three states: `held`, then `handoff-started` (written just before the text is typed, after the stuck-terminal check of §6 and the revalidation below pass), then `handed-off` (written when typing returns).
  - **Revalidation just before hand-off.** A brief can sit `held` for hours behind a stuck terminal, so its authority is checked again at the last moment. Immediately before writing `handoff-started`, the receiving machine asks the current lease holder, through a second router-only command in the same family, `purposeBriefCurrent`, whether the brief still stands. The holder answers from its own current records, with no model call. The receiving machine pulls the lease first and accepts the answer only when the `MeshRpc` envelope is signed by the machine that freshly pulled lease names as holder at its current epoch; an answer from any other machine is treated as the holder being unreachable. The brief closes as `superseded`, with the reason, and nothing is typed, if any of these changed since it was built:
    - the lease epoch;
    - the destination session's ownership of the project, re-resolved as at dispatch;
    - audience access: any item now fails the source-access check for someone in the destination conversation;
    - the direction revision: the project's purpose record has a newer revision than the one the brief names, a quote in it no longer matches its stored message, or an owner message newer than that revision, in the project's own conversation or among the record's search candidates, has not yet been judged.

    The receiving machine also checks locally that the destination session still exists and is still bound to the project. If the holder cannot be reached, the entry stays `held`.
  - **A held entry never outlives its slot.** A `held` entry closes as `superseded` at the next slot's scheduled time, whether or not that slot produces a replacement brief.
  - **Seen record.** When the custody entry commits, the receiving machine writes a replicated `purpose-intake-seen` record for the brief id. Any machine drops a later copy of a brief whose id already has a seen record, so a retry after an ownership move is dropped by the new owner too.
  - **Closing custody.** An entry closes when it reaches `handed-off`. If it has not reached `handed-off` within the hand-off time limit (2 minutes from `handoff-started`, a starting value), it closes as `unknown`. An entry that stays `held` because the terminal is stuck is not timed out; it closes as `superseded` at the next slot's scheduled time (§6), or earlier if revalidation fails. The receipt arrives later and only upgrades the brief to `delivered`.
  - **Recovery after a restart or takeover.**
    - An entry still `held` (hand-off never started) is handed to its session once, after the stuck-terminal check and the revalidation pass.
    - An entry left at `handoff-started` is ambiguous: the text may already be in the session. Before anything is replayed, it is reconciled against the destination session's transcript, using the same envelope-hash match as the receipt. If the transcript shows the message, the entry is `handed-off`. If a stranded-draft marker exists for it, the existing sentinel handles it (§6). If neither can be established, the entry stays `unknown` and is never re-submitted.
  - **Lifetime.** Seen records are kept for the sender's retry window (the brief's slot plus the next slot) and are then dropped. All of this runs only under the purpose-review flag and capability gate (§1).
- **Retries.**
  - A brief is retried only after an explicit failure, and a retry carries the same brief id.
  - A brief whose state is `unknown`, for example an ambiguous hand-off that the transcript could not settle, is never re-sent. Its hold closes as `superseded` at the next slot's scheduled time, or earlier if a machine-away record exists for the machine that held it.
  - A superseded brief counts neither as delivered nor as an unanswered re-ask.
- **Observe mode changes no live behaviour.** In `observe` mode, everything the review writes is a shadow record, and every consumer that could act on one is gated on `dispatch` mode:
  - brief records are written with state `not-sent-observe`, and a retry or re-ask that would have fired is recorded and suppressed;
  - no card is opened;
  - a tree mismatch never suspends the judge;
  - no deliverable, urgent or not, enters the stall path;
  - no lifecycle action is carried out;
  - no Chief of Staff request is sent.

  Node judgments, wakes and lifecycle state are therefore exactly what they would be without S11. Only the shadow document (§10) shows what would have happened.
- **Lifecycle actions.** In `dispatch` mode only:
  - **Close and merge** always become held decisions when the purpose review proposes one. Merge rests on irreversible consequence: the Chief of Staff's lifecycle events have a `reopened` event but no way to undo a merge. Close can be reopened, so it is not irreversible. Holding it is this spec's own choice, a judgment floor rather than an invariant: a close proposed by the review comes from a drift judgment, not from a verified finish, and closing ends the project's stall tracking and binding until it is reopened. No logged owner message reserving closes to the owner was found (a search of the attribution trail and the conversation history on 29 Nov returned none), so this is not attributed to any rule of the owner's or of Echo's. It does not change any close the Chief of Staff makes under its own recorded role, for example of a project whose finish it has verified; it applies only to closes this review proposes. Each is written as a `purpose-held-decision` record and shown on one Work Board card.
  - **Accepting a mismatch on an owner-approved plan item** (above) is the third held-decision kind.
  - **Pause, resume, rebind and split** are reversible. They follow the agent's recorded role and standing owner policy, as they do today, and are reported in the owner document, not asked. If the recorded role does not cover one, it is reported as a proposal and nothing is done.

  **The card.** It uses a fixed vocabulary: the action is "close", "merge into" or "accept plan change", the targets are registry project or node ids rendered as their names, and the only other text is one reviewer's note under the same label and cap as a brief's. It has one immediate action, an Approve or Decline slip in the app, and it is applied only on the owner's verified yes. It never sends the owner to the dashboard. This keeps cards for real asks only, as the owner ruled for Needs-you cards on 24 Nov.

### 9. The standing project and the reviewer's self-review

- **The standing project.** The owner asked for a built-in, standing project (149878). Instar has no general standing-project mechanism (Machine Stewardship is an Echo project, not code), so this slice provides this one project through `projectMomentum.purposeReview.standingProjectKey`. The key holds a registry project's `conversationKey` (for Echo, `telegram:149855`), the same key the registry and Momentum use for every project.
  - **Key set.** If the key resolves to a registry project, that project is the standing project. It is an ordinary project with its own conversation, and it gets its own result file like any other project.
  - **Key set but unresolved.** No project is registered. The standing project's health check fails, and the Chief of Staff gets one note.
  - **Key unset.** The flag registers "🧭 Project Alignment" with no conversation. Its health checks are computed by the server, it writes no result file of its own, and it is listed as an omission on the manifest.
  - **Echo.** Echo's key is set by a one-time step in the retirement procedure, before the flag is turned on for Echo, so a second project is never registered there (§Retirement step 0).
  - **No new topics.** No new conversation or topic is created for any agent (F9).
  - **Rating.** When a session is bound to the reused project, its rating comes from the independent self-review's verdict, mapped as in §7. A failed health check then lowers it: a missed or uncoalesced slot gives `stalled`, and any other failed check gives `unconfirmed`, with the failure named in `verdictWhy`. When no session is bound, the rating comes from the health checks alone: all passing gives `on-goal`, and a failure maps the same way.
- **Health checks.** Every due slot ran, was visibly coalesced or was recorded as skipped. Every eligible project (§1) received a verdict or a recorded "couldn't check". No quote that failed verification reached an owner or a session. `GET /work/projects/momentum/coverage` also reports how overdue the next purpose slot is. A slot overdue by more than one slot interval while the lease is healthy raises one Chief of Staff note.
- **The model-free self-check** runs every 3 hours, the owner's "every few hours" (150685). It raises two leads:
  - **No observed output:** a waking-hours window (07:00 to 23:00 local by default) with a due slot that neither ran nor was coalesced, or with no new verdict, record revision or confirmation.
  - **Off-purpose share:** only when a session is bound to the standing project, the share of that session's outgoing messages in the window whose words point to work other than alignment.

  A lead is never a verdict. The Chief of Staff gets it, reads the session state, and asks what the session is working on before it declares anything.
- **The independent self-review** runs only when a session is bound to the standing project. If none is bound, the 50-cent call is skipped and the health checks stand alone. When it runs, it is the first verdict of every full review. A separate model call judges the standing project against its own purpose record, with the same verdict values. It receives the messages themselves and the record revisions, not the keyword lead, and it classifies each message itself. Only then is its result compared with the lead, and the comparison tunes the lead.
- **Who hears.** A self-review finding goes into the self-review part of the owner document. The owner hears of it in the summary only when a correction failed, a close or merge decision is needed, or the owner has set a standing preference for this.

### 10. Owner surface and accuracy

- **One document per owner** per full review, through the existing documents feature. It covers only the projects that owner owns or has a signed share for.
  - Each project shows its purpose in its owner's words, its verdict, its deliverables with dates, its blockers, tree mismatches, unattributed work, requester findings, reported lifecycle actions, trend findings, and any open held decision by reference.
  - It uses plain language, with no commands, file paths or session names. A change number appears only as secondary detail, when the owner needs it to tell two similar items apart.
  - The document is informational. It carries no decision ask and never enters Needs-you; the only asks are the held-decision cards.
- **The shadow document.** During the paired run (§Retirement step 1), the built-in's document goes to Project Alignment, not the owner, so it can compare it with the prototype's.
- **Quiet by default.** The summary goes to the notification feed by default. Pushing it into a conversation is governed by a new notification category, `purpose-review` ("Daily purpose review"), registered in `src/messaging/notificationCategories.ts` (on the completion list). The owner sets it through `POST /notifications/categories/purpose-review/push` with his dashboard PIN or a recent confirming message, and it stays off until he does. Held-decision cards reach him whatever that setting is, because they need him.
- **Accuracy over time.** Every verdict, brief and tree mismatch keeps its outcome in a `purpose-outcome` record: whether the owner later corrected the verdict, whether the project confirmed and met the deliverable after a brief, and whether a mismatch was reconciled by a change, accepted, or expired.
  - When an owner correction shows that an upstream judgment was wrong (a message wrongly left out of a record, or a quote that lost a qualification), that judgment is graded too.
  - Outcomes go to the existing LLM decision-quality meter.
  - The owner document shows verdicts later corrected out of verdicts the owner explicitly assessed, with the assessed count beside the total, and unassessed verdicts counted as unknown.
  - It shows briefs followed by delivery as an association, not as proof that the brief caused it.

### 11. Records added to the journal

All go into the existing `project-momentum-record` kind, through Momentum's paced outbox. Each record carries the lease epoch it was written under (§1), or, for the self-describing writers, its writing machine's id. Each gets an entry in the record schema union and the receive validator, and inherits the parent's retention and compaction (§1). None is session-writable except the node field noted below.

**Line limit and pages.** The journal refuses a line over 80 KB (`REPLICATED_RECORD_MAX_ENTRY_BYTES`). Three 32 KB diff excerpts in one verdict would already exceed it, so no record inlines large evidence.
- Verdicts, purpose records and baselines hold bounded references: a pull request number and head commit, a message id, a content hash.
- Content that must be kept (diff excerpts, quote texts beyond the first few, long item lists) goes into `purpose-page` records of at most 64 KB each, referenced by hash. The credential scrubber runs on every page before it is written.
- A page carries the access scope of the record that references it, and its hash covers both the content and that scope, so the same content under a narrower scope is a different page.
- No route serves raw pages. They are read only by the renderer and the review pass, and they are shown only inside documents that apply the access check.
- The validator refuses any S11 record over 64 KB, naming the limit, so every record fits under the line cap.
- The manifest, the final and the render rule (§7) all require every referenced page hash to be held.
- A second machine reconstructs every verdict, result file and owner document from the records and pages alone.

**Writers checked against their origin.** These record types are written by a specific machine, and each body names that machine's id:
- `purpose-worktree-reading`, by the machine whose worktrees it reads;
- `purpose-pr-link`, by the machine whose server received the opener's session-authenticated call;
- `purpose-delivery-receipt` and `purpose-intake-seen`, by the machine whose stores hold the row and the custody entry;
- `lease-claim`, by the machine whose own `LeaseCoordinator` committed that epoch;
- every manifest, by the lease holder, which must also match the `lease-claim` for its epoch;
- `purpose-final-marker`, by the machine whose locally accepted candidate it names.

The receive validator refuses a record whose body machine id differs from the journal entry's `raw.origin`. `StoreValidateContext` does not carry the origin today, so adding it is on the completion list.

| Type | Writer | Content and limits |
|---|---|---|
| `purpose-slot` | lease holder | one slot: kind (daily, window, self-check), scheduled slot time, evidence window start and end as separate fields, frozen time zone, evidence watermarks, measured spend, and, when complete, the manifest: every expected project with its verdict reference or omission reason, plus the page hashes those verdicts reference |
| `lease-claim` | the machine whose own `LeaseCoordinator` committed that epoch through the lease store's compare-and-swap; never for an observed epoch | the machine id and the epoch; two claims for one epoch make it a tie for ordinary records, never for an accepted final |
| `purpose-record` | lease holder | one revision of one project's purpose record: hash, coverage, source-access scope, quote references with their attribution level; quote texts in pages |
| `purpose-verdict` | lease holder | one verdict for one project in one slot: item references with classes and `requestedBy`, blockers, coverage, the rating mapping, any couldn't-check reason |
| `purpose-baseline` | lease holder | per project at slot end: head commit, commit ids reachable since the previous baseline, and their patch ids, per linked open pull request and per bound worktree |
| `purpose-page` | lease holder | up to 64 KB of scrubbed content for one referencing record, carrying that record's access scope, addressed by a hash of the content and the scope |
| `purpose-tree-mismatch` | lease holder | one node, its project, the reason, and its expiry after one daily cycle; a later release record names the same node and how it was released (change, Chief of Staff acceptance with reason, owner card, or expiry) |
| `purpose-worktree-reading` | only the machine it describes | that machine's project worktrees: at most 200 entries per record, paged beyond that; each entry a worktree path hash, its session-recorded project binding, head commit, the commit ids reachable since the last baseline (the merge-base with the default branch for a first reading), at most 500 per entry, with whether each was pushed, their patch ids, a `truncated` flag and left-out count, and the index time; plus the read time as the staleness watermark and whether the reading was triggered by a pull request opener |
| `purpose-pr-link` | the receiving machine, from a session-authenticated route; session and binding stamped from the route | one pull request and the session and project that opened it |
| `purpose-delivery-receipt` | only the destination machine | one brief id, and the state (`consumed` or `responded`) its local S11 delivery row reached through S11's own transcript match |
| `purpose-intake-seen` | only the receiving machine | one brief id it took into custody from the lease holder through the `purposeBrief` mesh command; dropped after the sender's retry window |
| `purpose-deliverable` | lease holder | one proposed dated deliverable with a stable id and its message references |
| `purpose-brief` | lease holder | one brief for one audience, with a stable id, the purpose-record revision and epoch it was built from, its delivery states (attempted, accepted, not-accepted, handed off, delivered, failed, unknown, superseded with its reason, not-sent-observe, held-budget, or couldn't-send with the intake's reason), its receipt reference, and in observe mode the suppressed retries |
| `purpose-held-decision` | lease holder | one close, merge or plan-change acceptance proposal, its targets, and its card id |
| `purpose-outcome` | lease holder | one graded outcome of a verdict, brief, tree mismatch, upstream judgment or adjudicated `requestedBy` sample item |
| `purpose-final-marker` | only the machine whose accepted candidate it names | one slot id, the accepted candidate's path and content hash, its epoch and the machine id; written by a pool of one after acceptance, honoured only for slots scheduled before the agent's `purpose-pool` `several` entry (§7) |

**Not journal records.** Slot final candidates are signed files in the lease's git repository (§7), not journal records, so they never travel through the outbox and no replica can forge one; only the marker that names a pool of one's candidate is a journal record. S11's delivery rows live only in `purpose-delivery.db` on the receiving machine (§6); other machines read the replicated receipt.

The milestone node gains one optional session-writable field, `purposeDeliverableId`, accepted only under the capability gate (§1). The agent-wide `momentum-state` record gains three kinds in `validateOutageState`:
- `{ kind: 'cutover', mode: 'scripts' | 'builtin', at, lastDailySlot }`;
- `{ kind: 'purpose-timezone', zone, effectiveFrom }`;
- `{ kind: 'purpose-pool', size: 'one' | 'several', effectiveFrom }`.

### 12. Cost

The review has its own components in Momentum's `LlmQueue` instance. They are counted apart from the judge and wait-check budgets (parent §4.2) and from `momentum-priority` (S8). Window checks have their own component, so they can never spend the daily review's share.

| Component | Calls | Starting split of the daily cap |
|---|---|---|
| `purpose-records` | message relevance, quote qualification and endorsement checks | 100 cents |
| `purpose-daily` | the daily full review's verdicts and the tree check | 250 cents |
| `purpose-window` | window-check verdicts | 100 cents |
| `purpose-self-review` | the independent self-review, only when a session is bound | 50 cents |

- **The cap.** The total cap, `projectMomentum.purposeReview.llm.maxDailyCents` (default 500 cents, reached by existing agents through `migrateConfig`), is a hard ceiling: no judgment, split or retry may go above it.
- **Who sets it.** On Echo, the owner's standing $50-a-day discretionary grant is the owner authority under which the cap sits, as the parent's F7 already holds for Momentum. On every other agent, the per-agent default is set through the maturation review (§Maturation plan) or by the owner through config. Echo's grant is never the basis for another agent's default.
- **The split** between the four components is a judgment within the total. The Chief of Staff retunes it from measured spend and records each change with its reason.
- **Mechanics.** S11's components use the parent's spend ledger, with one rule added so that a successor always sees every call a holder made:
  - **One call at a time.** The review pass makes its model calls one at a time, never in parallel, and each call has a per-call ceiling of 30 cents (a starting value). A group too large for that ceiling is split.
  - **Reserve, and make the reservation visible, before calling.** Before each call, the holder writes a reservation for that call's ceiling, in the parent's 10-cent fenced blocks. On a pool of several machines it submits the call only after the reservation is visible to any successor: every other paired machine without a `machine-away` record has acknowledged holding the reservation in its committed replica, through a third router-only `MeshRpc` command in the same family, `purposeSpendHeld`, which each peer answers from its own replica. On a pool of one, local durability is enough, because the only possible successor is the same machine reading its own store. The holder settles the reservation with the real cost after the call.
  - **A reservation that cannot be made visible.** If the acknowledgements do not all arrive within 60 seconds (a starting value), the call is not submitted and the pass makes no further calls. Its remaining projects are "couldn't check (spend not replicated)", and the reservation stays counted as spent.
  - **At takeover.** A successor reads the previous holder's spend stream through the complete-read gate, or up to that holder's last replicated entry if it has a `machine-away` record (§1). A reservation it can see that has not been settled is counted as spent in full. A machine coming back from away reads the spend streams from its peers, under the same gate, before it can spend.
  - **The promise.** Every submitted call had a reservation that every possible successor already held, so no call is invisible after a takeover, and the day's recorded spend stays within the ceiling. A settled cost can lower a reservation, never raise it. Splitting keeps each call under its per-call ceiling; a provider charging more than that for one call is outside what the spec controls, and such a charge is recorded on the slot record as an overrun (Accepted gaps, 4).
  - **Running out.** A project still unjudged when its component's cap is reached is "couldn't check (budget)", never a forced verdict. The full review orders the self-review and High-priority projects first.

## Fixed limits

| Number | Value | Basis | Counterexample considered | Verdict |
|---|---|---|---|---|
| Daily full review | 21:00 local, once a day, covering the whole period since the previous full review | the owner's "It needs to be daily at least" (149884); 21:00 is Echo's live time, and S8's assessment already waits for the folder | an owner who works nights | judgment-candidate: default; arbiter: the owner moves it |
| Window checks | 09:00, 13:00, 17:00 local | Echo's practice: Project Alignment's live midday job since 29 Nov 02:20. No owner words set these times | a drift that starts at 17:05 waits until 21:00 | judgment-candidate: default; arbiter: the owner, or the Chief of Staff within the window budget with a recorded reason |
| Window scope | every project with new evidence, plus High priority and the last review's flagged projects, by urgency, within the window budget | on 28 Nov the drifting projects were the busy ones | a quiet project drifts with no activity | judgment-candidate: the full review covers every project daily; arbiter: the Chief of Staff may add a project with a recorded reason |
| Self-check | every 3 hours | the owner's words on the re-grounding check, "I think your re-grounding check should happen every few hours" (150685); the only cadence the owner set, cited for the self-check only | a quiet 2.5-hour gap before a deadline | judgment-candidate: arbiter: the Chief of Staff may move it with a recorded reason |
| Waking-hours window | 07:00 to 23:00 local | the 28 Nov quiet window (01:05 to 10:24 PT) needed a waking-hours test so night quiet is not a stall | an owner active at 02:00 (151429 was sent at 02:07) | judgment-candidate: arbiter: the owner, through config |
| Off-purpose share lead | more than 1 in 5 messages | Echo's daily job uses this share; 27 Nov's independent review found almost all messages were not alignment work | a day spent rightly answering the owner about other projects | judgment-candidate: lead only; arbiter: the independent self-review call |
| "Substantial" side-quest work | no numeric floor; two calibration anchors | 28 Nov Scaling (substantial) and a single relay (not substantial) | a window with three medium side items | judgment-candidate: arbiter: the verdict call, measured in the first week from recorded outcomes |
| Quote span | word boundaries; at least 5 words or the whole message | a chosen floor threshold: fragments under 5 words were judged too likely to lose their meaning and qualifications; the whole-message exception keeps short replies quotable | the owner's one-word "Yes" approving a plan, quoted whole | judgment-candidate as a floor: the threshold can only be raised, through a reviewed change |
| Quote retry breaker | 5 consecutive failing runs, reopened on evidence of recovery | enough runs for a replica to catch up across two days of window checks | a source that takes a week to replicate: the breaker reopens when it catches up | judgment-candidate: arbiter: the Chief of Staff may allow more attempts with a recorded reason |
| Re-ask breaker | 3 unanswered re-asks, gap doubling | bounds nagging; matches the parent's park after 3 attempts | a session silent because of a real wait (which holds the hand-over); an urgent deliverable (handed over sooner) | judgment-candidate: arbiter: the verdict call, tighten only |
| Briefs | one per audience per project per slot | stable-id deduplication; avoids floods | two audiences need different items, which get separate briefs | judgment-candidate: arbiter: the verdict call decides the audiences, within the same caps and access checks |
| Reviewer's note | 600 characters, labelled, scrubbed | keeps model prose a small, visible part of a fixed template | a correction that needs more explanation | judgment-candidate with a floor that can only tighten: the cap may be lowered, never raised, and only through a reviewed change |
| Open pull request diff excerpt | 32 KB per pull request, stored in pages (starting value) | keeps a group call within input while showing what changed | a refactor whose purpose shows only deep in the diff | judgment-candidate: truncation is recorded and the model must answer couldn't-check if the missing part could decide; arbiter: the verdict call may read more within budget; measured in the first week of observe mode from the recorded truncations |
| Record size | at most 64 KB per S11 record | the journal's 80 KB line cap with margin | three 32 KB excerpts in one verdict, which go to pages | invariant; basis: external-constraint; evidence: `REPLICATED_RECORD_MAX_ENTRY_BYTES` |
| Worktree reading page | 200 entries per record | fits the record size limit with bounded entry fields | the 480 worktrees on the Studio, which page into three records | invariant; basis: external-constraint; evidence: the journal's line cap, through the record size limit |
| Seen-record lifetime | the brief's slot plus the next slot | the sender's retry window; after it, no retry of that brief can arrive | a delayed retry after two slots | invariant; basis: enumerable-domain; evidence: briefs are superseded at the next slot, so no retry outlives it |
| Reader staleness | 36 hours | set by the S8 reader, not this slice | a review that misses one evening | invariant; basis: external-constraint; evidence: `PURPOSE_REVIEW_MAX_AGE_MS` in the unchanged reader |
| Result file size | at most 524,288 bytes, trimming supporting evidence and never the verdict | the reader's own cutoff | a project with hundreds of quotes: trimmed, verdict kept | invariant; basis: external-constraint; evidence: the `st.size > 512 * 1024` check in the unchanged reader |
| Hand-off time limit | 2 minutes from `handoff-started` to `handed-off` (starting value); a `held` entry behind a stuck terminal is not timed out | typing a brief takes seconds; a stuck hand-off must not hold custody open | a very long brief on a loaded machine | judgment-candidate: arbiter: the Chief of Staff, from recorded hand-off times; an expired hand-off becomes `unknown`, never a re-send |
| Tree mismatch expiry | one daily cycle; ends the suspension only | a false mismatch must not block a node indefinitely | a real mismatch that needs two days to fix | judgment-candidate: arbiter: the Chief of Staff for ordinary nodes, who may re-raise it for one more cycle with a reason; for an owner-approved plan item the owner's card stays open and the Chief of Staff cannot accept |
| Pull request link window | 10 minutes after the forge's `createdAt` (starting value), and only before link-free credit settles | an opener's link call follows the open within seconds; a late link must not take credit away | a slow opener on a loaded machine, whose pull request then falls back to link-free credit | judgment-candidate: arbiter: the Chief of Staff, from recorded link delays, never widened past link-free settlement |
| Commits per worktree entry | at most 500, first baseline at the merge-base with the default branch (starting value) | bounds a reading on a long-lived branch | a branch with 800 new commits, recorded as truncated and incomplete coverage | judgment-candidate: arbiter: the Chief of Staff, from recorded truncations, within the record size limit |
| Per-call ceiling | 30 cents per S11 model call (starting value) | about twice the estimated 15-cent group call; bounds each reservation, which every possible successor holds before the call is made | a project whose evidence needs a larger call, which is split instead | judgment-candidate within the daily ceiling: arbiter: the Chief of Staff, from measured call costs |
| Codex stranded-draft recovery | main's framework-aware `MessageDelivery` records the marker; the existing `StuckInputSentinel` handles it | the sentinel already treats the marker as its only authority to touch a Codex composer | a draft with no marker, which the sentinel leaves alone | invariant; basis: external-constraint; evidence: `StuckInputSentinel.ts` about line 467 |
| Daily spend cap | 500 cents total by default | a hard ceiling; on Echo it sits under the owner's $50-a-day grant (parent F7); elsewhere it is a per-agent default set through the maturation review or by the owner. Every call's reservation is visible to any successor before the call is submitted, so spend stays within it across a takeover (§12) | an agent with 200 projects | invariant as a ceiling; basis: irreversible consequence (spent money is not recovered); arbiter of the value: the owner, or the maturation review for a fleet default |
| Reservation visibility wait | 60 seconds (starting value) for every other paired machine without a `machine-away` record to acknowledge a reservation | a replica normally holds a new entry within seconds; a call must never run unseen | a slow but healthy peer, which stops the pass's remaining calls for the pass | judgment-candidate as a floor: the call is never submitted unacknowledged; arbiter of the wait: the Chief of Staff, from recorded acknowledgement times |
| Pool of one | exactly one paired machine in the machine registry | only a machine with no peers at all has no one to disagree with its local final | a machine that cannot reach its two peers, which is not a pool of one | invariant; basis: enumerable-domain; evidence: the registry's paired-machine count, never the reachable-peer count |
| Component split | 100 / 250 / 100 / 50 cents (starting values) | starting estimate: about 9 group calls per full review and about 9 per day of window checks at roughly 15 cents each, plus record checks | window checks crowding out the daily review, prevented by separate components | judgment-candidate within the total; arbiter: the Chief of Staff, from measured spend |
| Paired-run minimum | 7 daily reviews and 21 window checks | one full week covers each weekday pattern and each verdict class Echo saw on 27 and 28 Nov | a week with no drift at all | judgment-candidate: arbiter: the maturation review decides whether the evidence covers every case |
| Wrong-attribution sample | every `requestedBy` assignment on a path when it has 20 or fewer in the week, otherwise 20 drawn at random, stratified across agreements and disagreements (starting value) | enough for an interval on an active path while keeping the adjudicator's weekly load small | a path with 3 assignments in a week, which is adjudicated in full and reported as too small for an interval | judgment-candidate as a floor: agreements are always sampled, sample size and unresolved count are always shown; arbiter of the size: the maturation review |
| Final candidates per slot | at most one per slot, epoch and machine; the first valid one in shared-branch order is accepted | a writer stops when its own path exists or a valid candidate is present | a rejected candidate left in the tree, which is ignored and never blocks the slot | invariant; basis: enumerable-domain; evidence: the candidate path names the slot, epoch and machine, and acceptance is fixed by facts set when the commit lands |
| Liveness note | slot overdue by more than one slot interval | a frozen pass shows within one window | a planned lease move | judgment-candidate: arbiter: the Chief of Staff may tighten it |

## Rollback

Turning `projectMomentum.purposeReview.builtin.enabled` off stops every slot, model call, record write and send.
- Records already written stay in the journal and are ignored.
- A published folder stays on disk and ages out of the reader's 36-hour window. Before dispatch cutover, S8 was never pointed at the built-in's output, so nothing changes for it. After cutover, turning the flag off leaves `projectMomentum.purposeReview.dir` alone, so the reader reads "no purpose review" after 36 hours, which is its safe default.
- Final candidates and markers stay in the lease repository's `purpose-finals/` directory and the journal, and are ignored.
- S11's delivery rows are only in its own `purpose-delivery.db`, so no S11 row ever reaches the shared inbound delivery store whose rows set the Codex lifecycle downgrade floor (§6). Neither turning the flag off nor rolling Instar back to an earlier version is blocked by anything S11 wrote.
- The optional `purposeDeliverableId` field on nodes is ignored.
- Pending custody entries already accepted are still handed off once and settled by receipt, under the same ambiguous-hand-off rule, so nothing in custody is lost or sent twice. No new brief is accepted.

On Echo, rollback during the paired run changes nothing visible, because the reader still points at Project Alignment's folder and Echo's scripts still run. After cutover, rollback reverses the cutover steps:
- the `cutover` record goes back to `scripts`;
- Echo's jobs are re-enabled;
- the reader key is pointed back at Project Alignment's folder;
- if the scripts have already been archived, they are restored from the archive, and `next-steps.json` is rebuilt from the built-in's confirmed deliverable records before the jobs restart.

Open `purpose-brief` records are reconciled against their receipts before either side sends anything, so no brief is sent twice.

## Decision points touched

| Decision point | Classification | Floor and arbiter |
|---|---|---|
| Whether a message belongs in a project's purpose record | judgment-candidate | floor: only stored messages; a passing mention or comparison is not added; reason recorded; incomplete coverage makes the record incomplete; arbiter: the `purpose-records` call, with the Chief of Staff able to link a message with a recorded reason |
| Quote text match | invariant; basis: enumerable-domain; evidence: NFC plus whitespace-collapsed substring test against the stored message, the same on every replica | a failing quote is withheld; no override |
| Quote span shape | judgment-candidate as a floor | floor: word boundaries and at least 5 words or the whole message, a chosen threshold; arbiter: raised only through a reviewed change |
| Message sender | invariant; basis: enumerable-domain; evidence: the origin machine's adapter record of the sender | a message not from the attributed person is never quoted as theirs |
| Attribution level of a span ("sent by the owner" or "the owner's direction") | judgment-candidate | floor: every span in a verified owner message is "sent by the owner"; it becomes direction only with recorded contextual evidence of endorsement; any sign of pasting needs explicit endorsement; arbiter: the `purpose-records` call |
| Quote qualification and supersession | judgment-candidate | floor: a span that fails is withheld; the origin is exempt only from supersession; arbiter: the `purpose-records` call |
| Which work counts in a window | invariant; basis: enumerable-domain; evidence: commits whose patch id is not in the previous `purpose-baseline`'s set, and messages newer than it; earlier work is context only | deterministic; with no checkout on the lease holder, pull request evidence is couldn't-check |
| The daily window and folder date | invariant; basis: enumerable-domain; evidence: the previous full review's window end, evidence item ids, and the scheduled slot's local date | deterministic: the whole period, deduplicated by item id; the folder is named for the scheduled date, with window endpoints stored separately |
| Classing shipped and in-progress items | judgment-candidate | floor: delivery only from trusted shipped evidence; in-progress items, worktree hints and the session's outgoing messages count only as direction; self-written notes count as neither; necessary support must name the on-purpose deliverable it serves, or it is a side quest, and shipped support counts as on-purpose delivery with `supportOnly` recorded; arbiter: the verdict call |
| A window no verdict value fits | invariant; basis: enumerable-domain; evidence: the recorded predicates against the fixed value list in §5 | `couldnt-check (unclassifiable)`, counted; never a guessed value |
| "Substantial" side-quest work | judgment-candidate | floor: no numeric floor; the call lists the items it weighed and uses the two calibration anchors; arbiter: the verdict call, measured from recorded outcomes |
| Verdict | judgment-candidate | floor: aligned and partly require shipped on-purpose work; in-progress evidence can only move a verdict toward partly or drifted; incomplete coverage is couldn't-check, while an offline peer with complete committed history is not; blockers alone never mean drift; paused and closed only from the registry or an owner decision; arbiter: the `purpose-daily` or `purpose-window` call |
| Reply link (`purposeReplyOf`) | invariant; basis: enumerable-domain; evidence: a new field, separate from Threadline's `inReplyTo`, which is untouched; the server side of `telegram-reply.sh`, `app-reply.sh` and `POST /messages/send` stamps it only when exactly one message was delivered to the session in the current turn (since the parent's last turn-end capture), or on a caller-named candidate the server verifies was delivered in that turn; otherwise none; stamping runs only under the flag and the capability gate | deterministic; for conversation tracing only, never a requester on its own; a failed candidate is dropped and logged, and no send is ever refused over it; Threadline is uninstrumented and named as such in coverage |
| Who requested side-quest work (`requestedBy`) | judgment-candidate | floor: requires a verified `purposeReplyOf` to a recorded request id minted by the Chief of Staff or Momentum request path or at intake; never from timing, wording or topic; commits and Threadline items never carry one; default "no requester recorded"; model disagreement reported apart from an error rate estimated weekly from an independently adjudicated sample that includes agreements, with sample size, unresolved count and interval shown; arbiter: the verdict call judges whether the linked message asks for the cited work, with its reason recorded |
| Adjudicating a sampled `requestedBy` assignment | judgment-candidate | floor: the adjudicator produced neither model reading, is not named in the assignment and sees neither reading; the Chief of Staff session by default, the bound standing-project session when the Chief of Staff is the requester, otherwise unresolved; arbiter: that adjudicator |
| Whether to route a finding to its requester | judgment-candidate | floor: only when `requestedBy` is set and the side-quest work is judged substantial; nothing sent in observe mode; arbiter: the verdict call |
| Where a routed finding goes | invariant; basis: enumerable-domain; evidence: the recorded `requestedBy` names the Chief of Staff, another registry project or the owner | deterministic: an owner-document line, plus a Chief of Staff request or a brief to the requesting project |
| Verdict precedence when several predicates hold | invariant; basis: enumerable-domain; evidence: the fixed order in §5 over the predicates the verdict call recorded | deterministic; `drifted` before `partly` before `aligned`, and a verified `not-started` before `no-delivery-observed` |
| Pull request credited to a project | invariant; basis: enumerable-domain; evidence: an accepted `purpose-pr-link` (head commit in a bound reading, within 10 minutes of the forge's `createdAt`, before link-free credit settled) settles credit and is never contested afterward; with no link, the earliest bound reading that held the head commit while unpushed wins, settled when first found after the link window and then frozen | a tie or no qualifying reading means `unattributed`, listed in coverage |
| Worktree bound to a project | invariant; basis: enumerable-domain; evidence: the session binding recorded on the reading's machine for the session in that worktree | no recorded binding means no project |
| Rating mapping for the result file | invariant; basis: enumerable-domain; evidence: an ordered mapping from recorded verdict, lifecycle, Momentum stall verdict, blocker state and confirmed deliverable | deterministic |
| Which conversation a result file maps to | invariant; basis: enumerable-domain; evidence: `topicId` only on the first origin entry, from the bound `conversationKey`; none for a non-Telegram binding | deterministic |
| `nextDeliverable.date` | invariant; basis: enumerable-domain; evidence: the confirmed node's target, or null when unconfirmed | deterministic |
| Which manifest and final count | invariant; basis: enumerable-domain; evidence: a manifest's origin matches the `lease-claim` for its epoch, the epoch is not tied, and an accepted final names it; finals are immutable candidates at `purpose-finals/<slot-id>/<epoch>-<machine-id>.json` in the lease's git repository, each alone in its commit, written under the `GitKeyedLeaseStore` contract; the first candidate in shared-branch order whose Ed25519 signature verifies against the holder the lease file names and whose epoch equals the lease epoch in the tree of the commit that added it is accepted; a shallow or incomplete history accepts nothing | at most one accepted final per slot; a rejected candidate stays and never blocks the slot; anything arriving later, including a claim that would tie its epoch, is recorded and ignored |
| Finality across a change of pool size | invariant; basis: enumerable-domain; evidence: the `purpose-pool` entry's `effectiveFrom`, the origin-checked `purpose-final-marker`, and the hash and signature of the copied `local-` candidate | a slot with a marker or an accepted candidate is never finalized again; after growth no machine runs a slot until it holds the `several` entry and the pushed copy commit; if the former single machine is away first, its unreplicated slots are recorded unknown and never finalized |
| Whether a slot is skipped | invariant; basis: enumerable-domain; evidence: the eligible set from the registry and the trusted evidence readers, by slot kind (§1, §2) | skipped only when the set is empty; a failed evidence read means the slot runs |
| Whether a pool may finalize and publish | invariant; basis: enumerable-domain; evidence: the registry's paired-machine count, and `hasNoSharedMedium()` or a git store with pushes off | a pool of one finalizes locally; a pool of several needs the shared git medium, and without it runs observe-only and publishes no folder |
| Publishing the daily folder | invariant; basis: enumerable-domain; evidence: an accepted final, its manifest, every listed verdict and every referenced page held; staged and renamed at once; modification times from the final | deterministic; an accepted final is required; never changed after publishing |
| Which folder S8 reads | invariant; basis: enumerable-domain; evidence: observe mode publishes only to the observe folder, which no configuration points S8 at; `projectMomentum.purposeReview.dir` is set only by the dispatch cutover | an agent with S8 on and the dir unset reads "no purpose review" while S11 observes |
| Which projects reach S8's input | invariant; basis: enumerable-domain; evidence: each project's purpose record, verdict and cited sources carry access scopes (§3); a file is written only when every scope is readable by every bearer-token holder | restricted projects are omitted as "restricted source" |
| Whether a published rating may be used now | invariant; basis: enumerable-domain; evidence: `purposeReviewAccessFilter` re-checks the current access scope of every cited source, from the file's `recordRef` and `verdictRef`, on every register request and every suggestion pass | withheld when any source narrowed, or the record or verdict is not held, or `recordRef` is missing; applies during the 36-hour fallback and after rollback |
| Trimming an oversized result file | invariant; basis: enumerable-domain; evidence: a fixed trim order over supporting fields, with the verdict fields never trimmed | deterministic |
| Which record wins for a project and slot | invariant; basis: enumerable-domain; evidence: the highest lease epoch | stale epochs refused |
| A record checked against its origin | invariant; basis: enumerable-domain; evidence: the body's machine id equals `raw.origin`, and for manifests and finals the `lease-claim` for the epoch | refused otherwise |
| Tree mismatch and suspension of done judgments | judgment-candidate | floor: only the named nodes are suspended, and only in `dispatch` mode; release frees only the named nodes; expiry after one daily cycle ends the suspension; an ordinary node's mismatch then passes to the Chief of Staff, while an owner-approved plan item's stays with the owner's open card, which the Chief of Staff cannot accept; one card per node, deduplicated, with no repeat notice; outcomes are graded; arbiter: the `purpose-daily` call finds mismatches, the Chief of Staff accepts or re-raises ordinary ones |
| Delivery of a brief | invariant; basis: enumerable-domain; evidence: custody closes at `handed-off` or the hand-off time limit; S11's own delivery row, in its own SQLite file and never the shared inbound delivery store, moved by S11's own transcript match for Claude Code and Codex, gives a replicated `purpose-delivery-receipt` for `consumed` or `responded`, which upgrades the brief to delivered; intake acceptance and screen text never count | deterministic; does not depend on Stage B; an intake that cannot track the destination refuses the brief with its reason |
| Holding a brief from a terminal showing a usage-limit notice or menu | invariant; basis: enumerable-domain; evidence: `UsageLimitWatch.isLimited()` and `tailShowsMenu`, both run on the receiving machine at custody, just before `handoff-started` | the entry stays `held`, is handed off once the terminal clears and revalidation passes, and is superseded at the next slot's scheduled time otherwise |
| Revalidating a held brief just before hand-off | invariant; basis: enumerable-domain; evidence: the lease epoch, the destination's ownership, source access for the destination conversation and the purpose-record revision, each compared by the holder with what the brief was built from, with no model call | any change supersedes the brief with its reason; an unreachable holder leaves it `held` |
| Accepting and deduplicating a brief at intake | invariant; basis: enumerable-domain; evidence: only the router-only `MeshRpc` command `purposeBrief` reaches the intake, authenticated by the envelope's Ed25519 signature and single-use nonce, never a lease nonce; the sender must be the holder named by the receiver's freshly pulled lease at the brief's epoch; deduplication is on the brief id alone, through replicated seen records | the delivery row is written first, keyed by brief id, then custody commits; boot marks a row without custody `not-accepted`; an ambiguous hand-off is reconciled against the transcript and otherwise stays `unknown`, never re-submitted |
| Codex stranded-draft recovery | invariant; basis: external-constraint; evidence: the existing `StuckInputSentinel` treats the stranded-draft marker as its only authority over a Codex composer | Main's framework-aware `MessageDelivery` path already records the marker. S11 only observes a successful submit. |
| Proposed deliverables and dates | judgment-candidate | floor: within what the owner approved and the agent's recorded role; each rests on verified direction spans; arbiter: the verdict call |
| Deliverable confirmed | invariant; basis: enumerable-domain; evidence: a node revision carrying `purposeDeliverableId`; chat replies never count | deterministic |
| Re-ask timing and hand-over to the stall path | judgment-candidate | floor: doubling gap, breaker at 3, stable-id deduplication; a judge-ruled real wait covering the silence holds the hand-over; arbiter: the verdict call, tighten only |
| Sending a brief | judgment-candidate | floor: `dispatch` mode only; fixed template; ownership re-resolved; every item passes source access; one per audience per project per slot; held as `held-budget` if the dispatch re-checks cannot finish, and superseded at the next slot; arbiter: the verdict call |
| Merge proposed by the review | invariant; basis: irreversible-consequence; evidence: the Chief of Staff's lifecycle events (`COS_LIFECYCLE_EVENTS`) include `reopened` but no event that undoes a merge | always a held decision, applied only on the owner's verified yes |
| Close proposed by the review | judgment-candidate | floor: always a held decision; only the owner can approve it, on his verified yes; this spec's own choice, because a review-proposed close comes from a drift judgment and a `reopened` event exists, so it is not irreversible; no logged owner message is cited for it; the owner is asked once, on a decision card before dispatch, whether he wants it (Open question 2); arbiter: the owner |
| Pause, resume, rebind or split proposed by the review | judgment-candidate | floor: only within the recorded role or a standing owner policy, and always reported; otherwise only reported as a proposal; arbiter: the Chief of Staff under the recorded role |
| Self-review drift or stall | judgment-candidate | floor: a lead is never a verdict; the Chief of Staff reads session state first; the call runs only when a session is bound; arbiter: the independent self-review call, then the Chief of Staff |
| Standing project resolution and rating | invariant; basis: enumerable-domain; evidence: `standingProjectKey` holds a `conversationKey`; it resolves against the registry or not; health checks map to a rating by the fixed rule in §9 | an unresolved set key registers nothing and fails the health check |
| Daily spend ceiling | invariant; basis: irreversible-consequence; evidence: spent money is not recovered | hard ceiling; every call's reservation is visible to every possible successor before the call is submitted, or the pass stops; on Echo under the owner's grant, elsewhere a per-agent default set through the maturation review or by the owner |
| Component split and per-call ceiling | judgment-candidate | floor: within the daily ceiling; calls one at a time, each reserved, and visible to any successor, before it is made; arbiter: the Chief of Staff, from measured spend |
| Observe mode | invariant; basis: enumerable-domain; evidence: every consumer of a shadow record is gated on `dispatch` mode | node judgments, wakes and lifecycle state unchanged |
| Promotion from observe to dispatch, and retirement of Echo's scripts | judgment-candidate | floor: off by default; a verified misrating blocks retirement unless the maturation review records the comparison that accepts it; arbiter: the maturation review |

## Multi-machine posture

Unified. Every new record replicates through the existing `project-momentum-record` kind, and every machine reads its committed copy locally.
- All model calls, verdicts, manifests, finals and sends happen on the Chief of Staff lease holder, and every lease-holder record carries its lease epoch. Each holder writes a `lease-claim` for an epoch its own `LeaseCoordinator` committed, so any machine can check which machine held an epoch.
- A daily slot's final is the first valid immutable candidate, a signed file of its own in the lease's git repository, written under the `GitKeyedLeaseStore` contract and accepted only when its epoch matches the lease epoch in the tree of the commit that added it, so at most one final is accepted per slot, a rejected candidate never blocks a slot, and no later record can overturn it. A pool of one (one paired machine in the registry) finalizes in its own store and writes a replicated marker; when the pool grows, those finals are copied into the shared tree before any slot runs, and a marked slot is never finalized again. A pool of several with no shared lease medium stays observe-only and publishes no folder.
- Slot claims, brief ids and deliverable ids are stable across lease moves.
- A new holder resumes a slot only after the complete-read gate (satisfied for an away holder by its `machine-away` record, up to its last replicated entry), never reopens a finalized slot, counts every unsettled reservation it can see as spent (each was acknowledged by every possible successor before its call was made), and reconciles open briefs against their receipts before sending.

Owner-message history is read through the existing pool history read. An offline machine does not stop the review when the lease holder holds its complete committed records for the window. Only incomplete coverage makes a verdict "couldn't check", and the review never guesses from one machine's partial view.

Some writers are not the lease holder, and each writes only about itself, under the origin check in §11:
- `purpose-worktree-reading`, from the machine whose worktrees are read (execution locality);
- `purpose-pr-link`, from the machine that received the opener's call;
- `purpose-delivery-receipt` and `purpose-intake-seen`, from the destination machine, because S11's own delivery file and the custody store are local SQLite on that machine. Their replicated records are what other machines read.
- `lease-claim`, from the machine that acquired the lease.
- `purpose-final-marker`, from the pool-of-one machine whose accepted candidate it names.
- Published ratings are re-checked for current source access on the machine that serves or uses them, through `purposeReviewAccessFilter` (§7), from its own replica.
- The stranded-draft marker is recorded, and `StuckInputSentinel` acts on it, on the session's own machine, unchanged.
- The stuck-terminal check runs on the destination machine, because `UsageLimitWatch` reports only its own machine and `tailShowsMenu` needs the session's own pane.

Briefs travel only through the router-only `MeshRpc` command `purposeBrief`, and a held brief is revalidated with the current holder through `purposeBriefCurrent` just before hand-off. Spend reservations are acknowledged by peers through `purposeSpendHeld`. The receiving machine writes S11's own delivery row and runs S11's own transcript match, so delivery tracking does not depend on Codex Stage B.

The result folder is a deterministic projection rendered on every machine from replicated records, so it is not a machine-local state surface. This slice adds no machine-local surface, so no `machine-local-justification:` key is needed. The prototype's Telegram Web read through one laptop's browser profile is not carried into the built-in (§Retirement).

## Maturation plan

- **Prerequisite:** S11 does not start a rung until the parent's Momentum has reached its Echo rung (dev-agent-live in the parent's maturation plan) and every pool machine advertises the `projectMomentum.purposeReview` capability.
- **test-agent-live:** a throwaway test agent runs the feature in `observe` mode and replays every case below, so the first rung produces real records. Both self-review cases can be produced there: the agent's `standingProjectKey` points at a test conversation with a scripted session bound to it. That session replays the recorded 27 Nov messages for the off-purpose case, and sits through a window with only keep-alive turns for the quiet case. Two independent model readings must agree that each case got its expected records and verdict before Echo is enrolled.
- **dev-agent-live:** Echo, first in `observe` mode paired with Echo's scripts (§Retirement step 1), then in `dispatch` mode after the maturation review authorizes cutover.
- **fleet:** default-on for every agent only through a reviewed pull request, opened after the maturation review authorizes it. That review also sets the fleet's per-agent spend default (§12). Other agents start in `observe` mode.
- **graduation criterion:** the maturation review reads the paired-run evidence:
  - verdicts against the prototype's and against owner corrections;
  - quote failures and attribution levels;
  - requester findings, and requester coverage in two parts. First, from the original 28 Nov records, reported with every missing link counted as unknown; this shows the gap and proves nothing about the new paths. Second, on live paired-run traffic, the share of side-quest message items that carry a recorded requester, reported separately for each request path and each of the three instrumented reply paths, so a path that stamps nothing shows up by name; Threadline is listed by name as uninstrumented. Side-quest commits are reported as "no requester recorded" by design and are not counted against coverage. Beside coverage, per path: the model-disagreement rate, and the wrong-attribution rate estimated from the independently adjudicated sample, with sample size, unresolved count and interval (§5);
  - pull request credit: the unattributed rate, and the share of pull requests whose head commit was first seen already pushed, per machine (§6);
  - tree mismatches and how each was released;
  - briefs followed by delivery, against comparable projects without briefs;
  - couldn't-check rates by reason, including "spend not replicated" and "unclassifiable";
  - the revalidation-supersession rate for held briefs, by reason (epoch, ownership, audience access, direction revision, next slot reached), so a reason that supersedes most briefs shows up;
  - ratings withheld at use time by `purposeReviewAccessFilter`, by reason, and support-only verdicts per project;
  - owner asks the review creates: the held-decision cards from proposed closes and merges, and the owner cards kept open after a mismatch expired, counted per week and per project. The maturation review checks them against the Needs-you relevance lessons (cards only for real asks about things the owner uses, never agent-fixable items). A high count is a reason to narrow what is held, not to promote;
  - spend.

  It promotes on judgment from that evidence, never on a timer or a single number. A verified misrating blocks promotion unless the review records the comparison that accepts it.
- **dark-window:** 2 weeks on Echo after the flag is first turned on. Past that, the board raises it as dark too long.
- **ladder:** projectMomentum

## Retirement of Echo's scripts

Echo's prototype is the reference behaviour until the built-in proves itself. It consists of:
- **jobs:** `project-alignment-daily` (21:00), `project-alignment-midday` (09:00, 13:00, 17:00), and `project-alignment-regrounding` in `.instar/jobs.json` (every 3 hours);
- **scripts:** `owner-words-telegram-fetch.py`, `owner-words-build.py`, `owner-words-publish.py`, `project-alignment-evidence.py`, `purpose-check-digest.py`, `project-alignment-send.sh`, `project-alignment-regrounding.py`, and the `verify-quotes.py` copies in the dated alignment folders;
- **state:** `next-steps.json`, which `project-wall-idle-check.py` reads so each 15-minute wake names the project's next step;
- **the opener:** `open-instar-pr.sh`, which stays and gains the `purpose-pr-link` call and the `Project:` line (§6).

Retirement proceeds in five steps, each with a condition rather than a date:

0. **Standing project key.** Before the flag is turned on for Echo, a one-time step sets `projectMomentum.purposeReview.standingProjectKey` to Project Alignment's conversation (topic 149855) and records it in the cutover record's history. No second standing project is ever registered on Echo.
1. **Paired observation.** Starts when the maturation prerequisite holds and step 0 is done. On Echo the built-in runs in `observe` mode, publishes to the observe folder (§7), and sends its shadow document to Project Alignment. Echo's scripts keep running and sending, and any reader configuration stays as it is. Each built-in verdict is compared with the prototype's verdict for the same project and window.
2. **Graduation review.** Raised after the paired-run minimum (7 daily reviews and 21 window checks). The evidence must cover each verdict class, a failing quote, an unendorsed pasted span, a missed deliverable date, an unconfirmed deliverable (including an urgent one), both self-review cases, a requester finding with requester coverage measured on live paired-run traffic for every request path and instrumented reply path, an adjudicated wrong-attribution sample, a tree mismatch and each way it can be released, a held brief superseded by revalidation, and each of the eight 28 Nov false alarms. It comes from live paired runs, verified replays, or controlled tests on a throwaway agent where neither exists.
3. **Cutover.** Only after a completed daily slot, and only once the `project-wall-idle-check.py` checklist item below is done. Before the mode moves:
   - the last reviewed window, the confirmed deliverables and the delivery receipts are reconciled, so neither side repeats an effect;
   - the last completed daily records are re-rendered into `.instar/state/purpose-review/`, so the new folder exists before anything points at it.

   Then the `cutover` record moves to `builtin`, `projectMomentum.purposeReview.dir` is pointed at the new folder (the same dispatch cutover every agent uses, §7), the built-in moves to `dispatch`, the owner document goes to the owner, and the three jobs are disabled. Briefs recorded during observation stay `not-sent-observe` and are never sent at cutover.
4. **Archive.** Seven days after cutover with no verified misrating, the scripts and `next-steps.json` move into an archive folder in Echo's agent home. Nothing is deleted. The 3b checks in `project-alignment-daily` (the rule 7 sample and the private-detail scan) are not part of the purpose review. At this step the daily job is rewritten to contain only those checks, and it stays Echo's own job.

**Completion list and retirement checklist.** Each item has an owner and gates a step:

| Item | Owner | Gates |
|---|---|---|
| Record the 28 Nov 02:50 incident as unverified because the original delivery log is unavailable. Validate the live draft-recovery behavior with the existing framework-aware delivery test (§6). | Project Momentum | the S11 verification run |
| Preserve the Codex stranded-draft marker supplied by main's framework-aware `MessageDelivery` path. | Project Momentum | the S11 pull request |
| Request ids: minted by the Chief of Staff and Momentum request paths, and recorded at intake for owner messages in a project conversation | Project Momentum | paired observation (step 1), so the requester-coverage evidence exists |
| `purposeReplyOf` stamped server-side on `telegram-reply.sh`'s route, under the exactly-one-delivered rule for the current turn, with a caller-named candidate verified against the turn's deliveries, dropped and logged on failure, never refusing a send, and only under the flag and capability gate (§5) | Project Momentum | paired observation (step 1) |
| `purposeReplyOf` stamped server-side on `app-reply.sh`'s route, under the same rule | Project Momentum | paired observation (step 1) |
| `purposeReplyOf` stamped on `POST /messages/send`, under the same rule | Project Momentum | paired observation (step 1) |
| A regression test that Threadline's `inReplyTo` checks and warm-reply rule are unchanged, and that Threadline is reported as an uninstrumented path in requester coverage | Project Momentum | the S11 pull request |
| `requestedBy` set only on the verdict call's recorded judgment that the linked message asks for the cited work; the weekly model-disagreement reading and the independently adjudicated wrong-attribution sample | Project Momentum | paired observation (step 1) |
| Replicated `lease-claim`, written only for an epoch the machine's own `LeaseCoordinator` committed | Project Momentum | the S11 pull request |
| Slot finals as immutable candidates per writer in the lease's git repository, under the `GitKeyedLeaseStore` contract (a refused or unconfirmed push drops the commit and reverts the path), and the reader's first-valid-in-shared-branch-order acceptance (signature, epoch equal to the lease epoch in the tree of the adding commit, one candidate per commit, fail closed on a shallow clone); not a CODEOWNERS path, reviewed as ordinary code by the sessions that own the lease code | Project Momentum | the S11 pull request |
| The `purpose-final-marker` record, the `purpose-pool` state entry, the copy of local finals into the shared tree before the first slot after the pool grows, no slot on any other machine until it holds both, the away-machine `unknown` rule, and the stuck-push reason and note | Project Momentum | the S11 pull request |
| `purposeReviewAccessFilter`, called by the priority route in `projectMomentumStopgapRoutes.ts` and by `MomentumPrioritySuggestionService`, re-reading the result file at the reader's `source`, failing closed when the file is missing, unparseable or lacks `recordRef`, or the record is not held | Project Momentum | the S11 pull request |
| The eligible set worked out before a slot is skipped (§1) | Project Momentum | the S11 pull request |
| The `purposeBriefCurrent` answer accepted only from the holder named in the freshly pulled lease | Project Momentum | the S11 pull request |
| Pool size from the registry's paired machines; local finality only on a pool of one; observe-only and no folder on a pool of several with no shared medium or with pushes off | Project Momentum | the S11 pull request |
| The `MeshRpc` commands `purposeBrief`, `purposeBriefCurrent` and `purposeSpendHeld`, router-only, in the `deliverMessage` family, authenticated by the envelope signature and nonce | Project Momentum | the S11 pull request |
| Spend reservations acknowledged by every other paired machine without a `machine-away` record before each call, and the pass stopping when they are not | Project Momentum | the S11 pull request |
| Held-brief revalidation just before `handoff-started`, and a `held` or `held-budget` brief superseded at the next slot | Project Momentum | the S11 pull request |
| Custody: the delivery row written first and keyed by brief id, custody committed second, boot reconciliation of rows without custody, the three custody states, the stuck-terminal check at custody, transcript reconciliation on recovery, and the `purposeBrief` mesh command as the intake's only entry | Project Momentum | the S11 pull request |
| S11's own delivery matcher for Claude Code and Codex (envelope-hash match against the transcript or rollout user message, wrap and bracketed-paste normalized, moving S11's delivery row whether or not Stage B is active), S11's own `purpose-delivery.db` that never touches the shared inbound delivery store, and the replicated `purpose-delivery-receipt` writer | Project Momentum | the S11 pull request |
| The observe folder for every agent, and the dispatch cutover as the only thing that sets `projectMomentum.purposeReview.dir` | Project Momentum | the S11 pull request |
| Restricted-source projects left out of S8's input | Project Momentum | the S11 pull request |
| Worktree readings: merge-base first baseline, 500-commit cap per entry, truncation recorded | Project Momentum | the S11 pull request |
| `StoreValidateContext` carries the entry's origin, so the receive validator can check self-describing writers | Project Momentum | the S11 pull request |
| The `purpose-review` category in `src/messaging/notificationCategories.ts` | Project Momentum | the S11 pull request |
| `purpose-pr-link` route, with the 10-minute window read from the forge's `createdAt` and the unpushed-in-a-bound-reading rule, and the pre-push reading call, link call and `Project:` line in `open-instar-pr.sh` and in Instar's development tooling's pull-request path | Project Momentum | paired observation (step 1) |
| `standingProjectKey` set for Echo (step 0) | Project Momentum | paired observation (step 1) |
| `project-wall-idle-check.py` reads each project's next step from the built-in's confirmed deliverable records instead of `next-steps.json` | Project Alignment | cutover (step 3); `next-steps.json` retires only after this |
| If the S8 reader is switched on against the prototype's folder before cutover, Project Alignment is told first and adds a separate first origin entry carrying the project's own topic to each prototype file, never reordering existing quotes (§7) | Project Alignment | switching the reader on before cutover |
| One decision card asking the owner whether review-proposed closes should keep waiting for him (Open question 2), asked once | Project Momentum | dispatch cutover (step 3) |
| The owner-ask volume metric (held-decision cards and owner cards kept open after expiry) in the maturation evidence | Project Momentum | the graduation review (step 2) |
| The CMT-2422 carrier text is corrected so its excerpt is complete and names Project Momentum as builder and Project Alignment as reviewer | Project Momentum | this spec's convergence |

The Telegram Web read (`owner-words-telegram-fetch.py`) is not reproduced. The built-in reads stored conversation history from every machine and states its coverage, so a gap shows as "couldn't check (history incomplete)" instead of being filled from a browser on one machine.

## Replay and test cases

Reader compatibility (run against the unchanged `MomentumPurposeReview`):

1. A published folder is read by the reader with every project mapped to its own conversation and the expected rating, verdict and next deliverable.
2. Each rating in the mapping is produced from its inputs, in the stated order.
3. On a normal day, a couldn't-check project has no file, and the reader reports no review for it.
4. Two projects sharing one topic: neither file is written, and both verdicts record the reason.
5. A file that would exceed 524,288 bytes is trimmed in the stated order and read by the reader. Its `rating`, `verdict`, `verdictWhy` and `nextDeliverable` are unchanged, and size never turns a verdict into couldn't-check.
6. A project bound to an app conversation gets a file with `conversationKey` and no `topicId` on any entry, and the reader skips it without error.
7. A project whose origin quote sits in the Chief of Staff topic, as 11 of Echo's 28 Nov records do, maps to its own bound topic, and several such projects do not collide.
8. A project whose origin quote is withheld still maps to its bound topic through the placeholder first entry, never to a later quote's topic.
9. Two machines publish byte-identical folders with identical modification times from the same records. A record with a lower lease epoch for the same project and slot is refused by the renderer.
10. The S8 assessment runs once on a published folder, and window checks never change it.
11. A day on which every project is couldn't-check: the folder is published with the `status.json` marker and no result files. The reader falls back to the previous day's folder while it is within 36 hours, the owner document says so, and after 36 hours the reader reports no review.
12. An unconfirmed deliverable has `nextDeliverable.date: null`, and the reader reports no missed date for it. Its proposed date is in `deliverables[]`.
13. **Partial publish.** The lease holder crashes after writing 20 of 40 verdicts. No folder appears. A 46-minute outage follows. The new holder passes the complete-read gate, finishes the slot, commits the manifest and the final, and publishes the whole folder in one step with the final's completion time as every modification time. S8 sees exactly one complete folder, never a partial one.
14. **Competing completions.** On a shared git medium, after a lease move, valid manifests for one slot exist from epochs 7 and 8. Epoch 7's candidate lands first. Epoch 8's writer pulls, finds an accepted candidate for the slot and stops. Delivered in either order to a third machine, only epoch 7's candidate is accepted and published. A manifest whose origin does not match the `lease-claim` for its epoch is refused, and a candidate whose signature does not verify against the holder the lease file names is rejected.
15. **Finality survives a late manifest.** Epoch 7 finalizes and publishes the folder, and S8 consumes it. Epoch 8's manifest for the same slot is delayed and arrives afterward. It is recorded, the finalized folder is not replaced, and S8's assessment for that folder is not repeated.
16. **Same-epoch tie.** Two `lease-claim` records exist for epoch 9 from different machines. Neither machine's ordinary records for epoch 9 count. The tie does not touch finality: on a shared git medium a final is accepted only by its signature and the lease epoch in its landing tree, and on a pool of several with no shared medium no final or folder is ever written (case 103). An unfinalized slot is resumed by the epoch-10 holder after the complete-read gate.
17. **Consecutive evenings and a late finish.** The reviews scheduled for 21:00 on 28 and 29 Nov publish `alignment-20261128` and `alignment-20261129`. When the 29 Nov review completes at 00:40 on 30 Nov, its folder is still `alignment-20261129`, and its evidence window's start and end are stored separately on the slot.
18. A manifest whose verdicts reference a page that has not arrived: the folder is held until the page arrives, then published.
19. On an agent whose only project is the standing project, or with zero active projects, and with no closed or paused project that has trusted evidence of new work in the window, the slot is recorded as skipped, with no model call and no folder (the empty-slot half of case 117).
20. A change to `config.timezone` at 14:00 takes effect at the next daily boundary as computed in the old zone; that day's folder and windows use the old zone throughout, and S8's yesterday fallback finds the folder on the day of the change.

Quotes and authorship:

21. Pass and fail on exact boundaries: a straight apostrophe quoting a curly source fails, and the span copied from the source passes. The stored message 150286 reads "It’s extremely troubling…" with a curly apostrophe, and a straight-apostrophe copy of it is the failing case. The test also covers a changed word, a truncated span, a span that starts mid-word, a 3-word fragment, a one-word whole message ("Yes", which passes), and a message edited after capture.
22. **Unknown authorship.** Two owner messages contain identical text with no forward flag, no quote marker and no stored original. In one the owner adopts it ("do this"); in the other he does not. Both spans are "sent by the owner". Only the first becomes direction, with the endorsement evidence recorded.
23. A pasted paragraph that matches another person's stored message is only a candidate, and no deliverable rests on it.
24. A replica whose copy of a message shows a different sender from the origin machine's adapter record: the origin record wins.
25. A superseded position presented as current fails; the origin keeps its label and passes.
26. A failing quote is withheld alone; the brief still goes out with its other items; a deliverable resting only on it is left out.
27. An owner message withdrawing a direction, arriving between proposal and dispatch, rebuilds the record and stops the brief.
28. A quote fails 5 runs because its replica lags, and the breaker stops retries. The replica's stream then reads complete past the message, the breaker reopens, and the quote verifies.

Records and verdicts:

29. An owner correction in another conversation that describes the project without naming it is found; one that names it is found; an unrelated comparison mention is not added.
30. An unapproved plan reads "approval not found".
31. A paused project is not rated drifted for being paused; off-purpose work after the pause is reported.
32. A blocked project working on unrelated things is rated drifted; a blocked project with no side-quest work is rated blocked.
33. **The 28 Nov case.** A 4-hour window with zero merges and 12 outgoing messages from the project session, all routing other projects' work, gives `drifted` (rating `drifting`), not `unconfirmed`. The verdict cites the 12 messages.
34. **Daily window differs from the afternoon.** A morning spent routing for other projects, then one on-purpose ship after 17:00. The 17:00 window check saw only the routing; the 21:00 review over the whole day gives `partly`, never `aligned`, and the ship and the morning's messages each count once.
35. **Requester routing (constructed).** Same window as case 33, rebuilt with ids, since the original records carry none. The Chief of Staff's request path minted an id for each of its requests, the reply path stamped `purposeReplyOf` on each of the 12 replies (one delivered request per turn), and the verdict call judged that each linked request asked for the routing work cited. The items carry `requestedBy`, the owner document names the Chief of Staff, and the Chief of Staff gets one request. With requests from another project, that project gets a brief. In observe mode both are recorded and not sent.
36. The same 12 messages sent outside any delivered turn, so with no `purposeReplyOf`, give "no requester recorded", even though their timing follows requests from the Chief of Staff. An owner message arriving in the project's conversation gets a request id at intake, and a reply to it, the only message delivered in that turn, is linked to it. The owner is the requester only if the verdict call judges that his message asked for the cited work (case 105).
37. A window with zero merges and new on-purpose commits on an open pull request gives `no-delivery-observed`, never `aligned`. With a confirmed deliverable not yet due the rating is `on-goal`; without one, `unconfirmed`.
38. **Unchanged open pull request.** A pull request with side-quest commits and no new commits across three consecutive slots counts in the first slot only. In the next two it is context, and it does not keep the project drifted.
39. **Rebase.** The same pull request is rebased onto a new main with no new changes. Every rewritten commit's patch id is in the baseline set, so nothing new counts. On a lease holder with no checkout of the repository, that project's pull request evidence is couldn't-check.
40. A session message saying "merged the fix" with no merge in the trusted evidence is read as direction only. Nothing is counted as shipped, and the verdict is not `aligned`.
41. A window whose only shipped item serves the purpose, alongside substantial in-progress side-quest work, gives `partly`.
42. A session writes many messages describing on-purpose work while shipping nothing: the verdict cannot reach `aligned`.
43. A window with one relay among otherwise on-purpose work is not drifted (the not-substantial anchor).
44. **Tree check.** A node whose result contradicts the purpose gets one `purpose-tree-mismatch`. In dispatch mode the judge suspends done judgments on that node only, and a sibling node's done judgment still runs. A later node revision makes the comparison agree, and the release frees that node and no other.
45. **Tree mismatch releases.** A second mismatch is accepted by the Chief of Staff with a recorded reason, and only its node is released. A third, on an item of an owner-approved plan, opens one "accept plan change" card, and the node is released on the owner's verified answer. A fourth is never answered: after one daily cycle it stops suspending its node and passes to the Chief of Staff. All four outcomes are graded.
46. A reader without access to a source conversation sees nothing derived from it in the owner document, a brief or a page.
47. A report never includes a project its recipient has no share for.
48. **Second-machine reconstruction.** A verdict with three 32 KB excerpts is stored as references plus scrubbed pages, with no record over 64 KB. A second machine rebuilds the identical verdict, result file and owner document from the records alone. No route returns a raw page.

The 28 Nov false alarms, attribution and delivery:

49. The test-line journal rotates mid-window: every rotated file in the span is read, or the result is couldn't-check; never "eight hours, no output".
50. A coalesced window spanning two rotations reads all three files. If the middle one is unreadable, the result is couldn't-check.
51. A machine whose project directory is not a git checkout writes its own worktree readings, with bindings from its recorded session bindings. Its unpushed commits appear as in-progress items, and the project is not read as stale. A worktree reading whose body machine id differs from its `raw.origin` is refused. A window ending after the latest reading's watermark has incomplete coverage for that machine.
52. **Pull request credit.**
    - A pull request opened with the link call triggers an immediate reading. Its head commit is in that reading, bound to project A, so the link is accepted and A is credited. A later reading that finds the same commit in a worktree bound to project B does not contest it, and a second link from B is recorded and refused.
    - A pull request opened by a plain `gh pr create`, with no link, is credited to the project whose bound reading was the earliest to hold its head commit while unpushed.
    - Two such readings at the same earliest time, bound to different projects, leave it `unattributed`.
    - A link whose head commit appears in no reading bound to its project is not accepted.
    - A `Project:` line alone credits nothing.
    - A direct commit to main is credited only through the earliest bound reading that held it while unpushed.
    - A branch name matching a project changes nothing.
53. A peer is offline, but the lease holder has read its stream complete through the window's end: the project is judged and the verdict records its coverage. With the stream incomplete: couldn't-check, never "no session anywhere".
54. A session waiting on the test line with a recorded Momentum wait is rated blocked, not idle, and is not woken by the review.
55. The Codex tip "Press tab to queue a message" on screen does not count as an undelivered brief. A brief accepted by the intake is `accepted`, a completed hand-off is `handed-off`, and neither is delivered until the receipt arrives.
56. A Codex delivery whose row reaches `consumed`, and one that reaches `responded`, each produce a replicated `purpose-delivery-receipt`, and both count as delivered on another machine.
57. A brief bound for a machine where Codex Stage B is not active is accepted, S11's own delivery row is written, and S11's own matcher moves it to `consumed` for both a Claude Code and a Codex destination. A receiving intake that cannot track the destination session refuses the brief with its reason, and the sender records "couldn't send" with that reason in the owner document.
58. **Claude Code receipt.** A delivery to a Claude Code session is matched to its transcript user message by envelope hash, including when the terminal wrapped the text across lines and when it was surrounded with bracketed-paste markers. Different text with the same visible start does not match.
59. On the receiving machine, a brief in custody stays `held`, with nothing typed, while that machine's `UsageLimitWatch` reports a limit, and is handed off on the next custody pass after the limit clears. The same holds for a selection menu in the destination pane's tail. An entry still stuck at the next slot's scheduled time closes as `superseded`, and the 2-minute hand-off limit never times out a `held` entry.
60. **Lesson 8.** Verify main's framework-aware `MessageDelivery` path records the stranded-draft marker from the submitted text for Codex. Claude Code keeps its existing single-Enter path. The original 02:50 incident log remains unavailable. Verify separately that queued custody does not add requester context before the pane submits.
61. The purpose pass stops on the lease holder (a lost executable bit, a new holder with no jobs): the coverage route reports the overdue slot and the Chief of Staff gets one note.
62. A 13:00 window check judges only what is new since the 09:00 baseline. A confirmed step from the previous evening is read from the journal, not the inbox, even after 300 newer messages.
63. A Normal-priority project with new evidence in a window is included in that window's check.

Deliverables, briefs, lifecycle actions and the self-review:

64. A confirmed deliverable creates exactly one node link; its missed date shows as a node past target; it persists until done, re-dated or closed.
65. A chat reply saying "confirmed" without a node revision leaves the deliverable unconfirmed.
66. Three unanswered re-asks trip the breaker and hand the project to the stall path; an urgent one is handed over at once. When a judge-ruled real wait covers the silence, the deliverable is held as blocked and handed over only if the session is still silent after the wait ends.
67. A brief is not sent to a session that lost ownership between proposal and dispatch.
68. **Crash after the inbox commit.** The receiving machine writes the delivery row, commits the brief id and the envelope to custody (`held`), and crashes before the hand-off starts. On restart it recovers the entry and hands it off once. The entry closes at `handed-off`, and the receipt then upgrades the brief to delivered. The custody entry alone never counts as delivered.
69. **Ambiguous hand-off.** The receiving machine crashes after writing `handoff-started` and before `handed-off`. On restart, the destination transcript is checked first. In one run the message is there, and the entry becomes `handed-off` with no replay. In another it is not there and there is no stranded-draft marker, so the entry stays `unknown` and is never re-submitted.
70. **Hand-off time limit.** An entry that has not reached `handed-off` 2 minutes after `handoff-started` closes as `unknown`.
71. **Receipt loss across an ownership move.** The brief is taken into custody on machine A, which writes `purpose-intake-seen` for the brief id. The receipt is lost, and ownership moves to machine B. The retry carries the same brief id and is dropped by B as already received, even though B's lease epoch differs. When A's seen record had not replicated before A went away, the brief is `unknown`. Its hold closes as `superseded` at the next slot, or as soon as a machine-away record exists for A. It counts neither as delivered nor as unanswered.
72. A session that tries to pre-claim a brief id is refused on every path: a session-authenticated route, a bind token and the bearer token cannot reach the brief intake at all, and a `purposeBrief` call from a machine that the receiver's freshly pulled lease does not name as holder, or with a replayed envelope nonce, is refused.
73. **Observe mode changes nothing live.** In `observe` mode, a full day's replay runs with a drifting project, an urgent unconfirmed deliverable, a tree mismatch and a covered pause. No brief is sent and no card is opened. No node's done judgment is suspended. Nothing enters the stall path, no wake is sent, and no lifecycle action is taken. Node judgments, wakes and lifecycle state match a run with S11 off. The shadow document records what would have happened.
74. A brief whose dispatch re-checks cannot finish because the budget ran out is held with the label `held-budget` and not sent.
75. A project whose finding has two audiences, its own session and a requesting project, gets two briefs with different brief ids, one per audience.
76. A brief carries only template headings, verified direction spans and one labelled reviewer's note of at most 600 characters. Project-written text containing instructions never appears in it.
77. **Lifecycle actions.** A close proposed by the review becomes a held decision with a card that shows only "close", the project's name and one labelled note; it is applied only after the owner's verified yes. A pause the recorded role covers is carried out and reported in the owner document, with no card. A rebind the role does not cover is reported as a proposal, and nothing is done.
78. The owner document carries no decision ask and never appears in Needs-you. During the paired run it goes to Project Alignment, not the owner.
79. Replay of 27 Nov (the role mostly doing other projects' routing) raises the off-purpose lead, and the independent self-review, reading the messages without the lead, rates the role drifted. This runs on the throwaway agent with a scripted session bound to its standing project.
80. Replay of 28 Nov 01:05 to 10:24 PT (only keep-alive turns) raises the no-output lead, and the Chief of Staff's check reaches a stall from the session evidence. A quiet window with on-purpose work is not a stall. A window with real alignment work raises nothing. This also runs on the throwaway agent.
81. On an agent with no session bound to the standing project, no self-review call is made, and its rating comes from the health checks: all passing gives `on-goal`, a missed slot gives `stalled`, and any other failure gives `unconfirmed`. With `standingProjectKey` unset, the registered standing project has no conversation and no result file, and it appears as an omission on the manifest.
82. Echo's `standingProjectKey`, set to `telegram:149855`, makes the existing Project Alignment project the standing project, which gets its own result file, and no new topic is created. A set key that does not resolve registers nothing, fails the health check, and raises one Chief of Staff note.
83. Verdict and brief outcomes reach the decision-quality meter, and the owner document shows the corrected-of-assessed count beside the total.
84. Spend: window checks reaching their budget never reduce the daily review's share. A full review on an agent with more projects than its budget allows judges the self-review and High-priority projects first and records the rest as couldn't-check (budget). Calls run one at a time, each reserved before it is made.
85. **Crash mid-call.** On a pool of two, the holder writes a reservation, the peer acknowledges holding it, the provider accepts the call, and the holder crashes before settling. The successor sees the unsettled reservation, counts it as spent in full, and the day's recorded spend stays within the ceiling.
86. A page with the same content under two different access scopes has two different hashes, and each is shown only to readers with its scope.
87. Capability gate: with one pool machine not advertising `projectMomentum.purposeReview`, the flag has no effect, a node carrying `purposeDeliverableId` is refused, and no keyed brief is accepted.
88. Cutover: attempted before a completed daily slot, it is refused. Performed, the new folder exists before the key moves. A rollback after archive restores the scripts and rebuilds `next-steps.json` from the confirmed deliverables.
89. The `purpose-review` notification category exists, the summary lands in the feed by default, and it is pushed only after the owner turns the category on with proof.

Round 5 additions:

90. **Observe mode opens no owner card.** An agent with S8 enabled and `projectMomentum.purposeReview.dir` unset turns S11 on in `observe` mode. The built-in publishes only to the observe folder, the dir stays unset, S8 reads "no purpose review", and no suggestion card is opened from S11's output. After the dispatch cutover the dir points at the dispatch folder and S8 reads it. A cutover on an agent whose dir points at another review is refused and the agent stays in `observe` mode.
91. **A late claim after the first rename.** Epoch 7's final is accepted from the lease repository, and a machine publishes the folder. A conflicting `lease-claim` for epoch 7 from another machine is then delivered. It is recorded, it voids nothing already published, the folder is not replaced, and every machine that renders later publishes the same folder from the accepted final.
92. **Restricted findings never reach the bearer register.** A project's verdict rests on a quote from a private conversation. The dispatch folder has no file for it, the manifest lists it as "restricted source", and the bearer response of `GET /work/projects/momentum/priorities` shows no purpose-review rating, date or reason for it. The owner document of a person with access to that conversation shows the verdict.
93. **Partly and drifted both hold.** A window has one small on-purpose ship and three shipped side-quest changes that outweigh it. The verdict call records both predicates, the verdict is `drifted` (rating `drifting`), and the owner document says some on-purpose work shipped.
94. **Requester coverage from 28 Nov.** Coverage computed from the original 28 Nov records reports every missing link as unknown, never as "no requester recorded" and never as covered. On live paired-run traffic, coverage is reported per request path and per reply path; a side-quest commit reads "no requester recorded" and is not counted against coverage.
95. **Each instrumented reply path stamps `purposeReplyOf`.** With the flag on and the capability gate holding, a session receives a delivered request and answers once through each of `telegram-reply.sh`, `app-reply.sh` and `POST /messages/send`. Each stored reply carries the delivered message's id in `purposeReplyOf`, stamped by the server side. A caller naming an id that was never delivered to that session in the current turn has its reply sent unchanged, with no `purposeReplyOf`, and the failed candidate is logged. A reply outside any delivered turn carries none. A Threadline send is untouched: its `inReplyTo` is still required on a warm reply and still checked against the authenticated inbound, and S11 records nothing for it.
96. **Expiry on an owner-approved plan item.** A mismatch on an item of an owner-approved plan goes unanswered for one daily cycle. It stops suspending the node, the owner's card stays open, the Chief of Staff's attempt to accept it is refused, and the mismatch is released only by the owner's verified answer or an agreeing change.
97. **Crash between the two custody writes.** The receiving machine writes the delivery row and crashes before committing custody. On boot the row is marked `not-accepted`, no seen record exists, the sender (which never received `accepted`) retries with the same brief id, the retry reuses the row, and the brief is handed off exactly once.
98. **A dead lower-epoch holder.** The epoch-7 holder dies mid-slot, and a `machine-away` record exists for it. The epoch-8 holder's complete-read gate is satisfied up to epoch 7's last replicated entry, so it resumes the slot and does not wait forever. Every call epoch 7 made had a reservation the epoch-8 machine had already acknowledged, so the successor counts all of them. A final that epoch 7 committed but whose manifest never replicated publishes no folder, and the next daily window starts at the end of the last published window.
99. **A late link.** A pull request's head commit was first seen unpushed in a worktree bound to project A, and credit settles to A once the link window closes. A link from project B, sent 40 minutes after the forge's `createdAt`, is recorded and refused, and A keeps the credit. A link from A sent within 10 minutes is accepted.
100. **A repeated date after a zone change.** A zone change makes the next daily slot fall on a local date whose folder is already finalized. No second folder is written under that name, the finalized folder is unchanged, the slot records `coalesced: date-collision`, and the next daily slot judges both periods once.
101. **A truncated commit list.** A worktree's first reading starts at its merge-base with the default branch. A branch with 800 new commits records 500 ids, `truncated: true` and 300 left out, and the project's in-progress evidence for that worktree is incomplete coverage, so a verdict that could depend on it is couldn't-check.
102. **A claim only for a committed epoch.** A machine that observed epoch 12 through the tunnel, but whose own `LeaseCoordinator` did not commit it, writes no `lease-claim` for it. A `lease-claim` whose body machine id differs from its `raw.origin` is refused.

Round 6 additions:

103. **Pools and finality.** A pool of three machines whose lease store has no shared medium runs S11 with `mode: dispatch` configured: it runs observe-only, writes no final, publishes neither folder, records each daily slot as `unpublished: no-shared-medium`, sends no brief, and the coverage route says why. The same holds for a git medium with pushes off. A pool of one (one paired machine in the registry) finalizes locally and publishes. A machine whose registry lists two paired machines, one of them unreachable, is not a pool of one and does not finalize locally.
104. **A refused final cannot land later, and does not block the slot.** The epoch-7 holder writes its candidate while a peer commits epoch 8. Its push is refused, its own commit is dropped and the path reverted, and no candidate exists. In a second run the dropped candidate is replayed onto the epoch-8 tree, simulating a later sync: it lands in a commit whose lease epoch is 8, and every reader rejects it. It stays in the tree. The epoch-8 holder pulls, finds the epoch-7 candidate rejected, writes its own candidate at its own path, and that candidate is accepted with the rejected file still present (case 118). A candidate with a bad signature is rejected the same way.
105. **A link is not a request.** The owner asks "What are you working on?" in the project's conversation. It is the only message delivered in that turn, so the reply is stamped with its id. The reply reports routing for another project. The verdict call judges that the question did not ask for that work, so the routing items read "no requester recorded", and no requester finding is routed to the owner. When the owner instead writes "please review the test line's change for them", the reply's items carry the owner as requester.
106. **Several messages in one turn.** Two messages are delivered to a session in one turn, the turn having started at the parent's last turn-end capture. The server stamps no `purposeReplyOf` on its own. A caller that names one of the two gets it stamped. A caller that names an id delivered before that capture, or never delivered, has the reply sent with no `purposeReplyOf`, and the candidate is logged. A caller that names none sends with no `purposeReplyOf`. No send is refused.
107. **Disagreement is not error.** In the weekly sample of ten `requestedBy` assignments on one path, the second model reading disputes one. The path reports a disagreement rate of one in ten, labelled as disagreement. All ten, the nine agreements included, go to the Chief of Staff session as adjudicator, which sees neither reading. It finds the disputed one right and one of the agreed ones wrong, and cannot decide a third. The path reports an estimated wrong-attribution rate of one in nine adjudicated, with one unresolved, a sample of ten and its interval, and the wrong one is graded in `purpose-outcome`.
108. **Rollback is not blocked.** On an agent with Codex Stage B off, a brief is received, delivered and receipted every day for a week. Every S11 row is in `purpose-delivery.db`. `compatibilityTombstones()` finds no S11 row, S11 causes no `codex-lifecycle-downgrade-floor.json`, and `UpdateChecker` allows a rollback to an earlier version.
109. **Three calls during a replication delay.** On a pool of two, replication to the peer is slow. The holder writes reservation 1 and waits; the peer acknowledges after 20 seconds, and call 1 runs. Calls 2 and 3 run the same way, each only after its own acknowledgement. The holder crashes after call 3 is submitted and before it settles. The successor sees reservations 1 and 2 settled and 3 unsettled, counts 3 in full, and the combined spend of both holders stays within the ceiling. No call ran before its reservation was acknowledged.
110. **A reservation that never replicates.** The peer does not acknowledge reservation 4 within 60 seconds. Call 4 is never submitted, the pass makes no further calls, its remaining projects are "couldn't check (spend not replicated)", and reservation 4 is counted as spent. On a pool of one, no acknowledgement is needed.
111. **A held brief outlives its authority.** A brief waits `held` behind a usage-limit notice. While it waits, in four separate runs: the owner withdraws the direction, so the purpose record gains a newer revision; the destination session loses ownership of the project; a person without access to a cited source joins the destination conversation; the lease moves to a new epoch. When the terminal clears, revalidation finds the change, the brief closes as `superseded` with that reason, and nothing is typed. With the holder unreachable, the entry stays `held`. With nothing changed and no replacement brief at the next slot, the entry still closes as `superseded` at the next slot's scheduled time.
112. A `held-budget` brief is superseded at the next slot and never sent late.
113. **A project that never started.** A project registered two days ago has no shipped or in-progress item in any baseline and no node revision beyond its creation. Both `not-started` and `no-delivery-observed` hold; the verdict is `not-started` (rating `unconfirmed`), and in dispatch mode the not-started brief is sent, with the template headings and next deliverable. In observe mode the same brief is recorded as `not-sent-observe`. A project with nothing shipped but with an earlier in-progress item gives `no-delivery-observed` and gets no not-started brief.
114. **The intake command.** A brief arrives through `purposeBrief`, authenticated by the envelope signature and nonce. The holder then refreshes its lease, which rotates the lease nonce, and a retry of the same brief still authenticates and is deduplicated by brief id. A brief from a machine that the receiver's freshly pulled lease does not name as holder is refused as an explicit failure, and the sender retries with the same id.
115. **Link theft.** Project B's session records a link for a pull request whose head commit only a worktree bound to project A saw unpushed. The link is refused and A keeps the credit. A's opener asks for its pre-push reading, the commit is recorded unpushed in A's worktree, and A's own link is accepted. A commit no reading ever saw unpushed is `unattributed`, even with a link.
116. **Expired owner cards stay single.** A mismatch on an owner-approved plan item expires and stays open for three daily cycles. There is one card for that node throughout, updated in place, with no repeat notice. The card and the held-decision cards from proposed closes are counted in the owner-ask graduation metric.

Post-round-6 resolution additions:

117. **A closed project with new work is reviewed.** An agent's only ordinary project was closed yesterday, and today a change credited to it merges. The daily slot's eligible set holds that project, so the slot is not skipped: the project gets a verdict, and its off-purpose work after closure is reported. The same agent on a day with no such evidence records the slot as skipped (case 19). With the merge reader failing while the eligible set is worked out, the slot runs and the project is "couldn't check".
118. **Recovery with a rejected candidate present.** Starting from case 104's tree, which holds the rejected epoch-7 candidate, three machines read the slot in different orders after the epoch-8 candidate lands. All three skip the rejected file, accept the epoch-8 candidate, and render byte-identical folders. An epoch-9 holder that arrives later finds an accepted candidate in step 2 and writes nothing.
119. **One commit, two candidates.** A commit that adds two candidates for one slot has both rejected, and the next valid candidate in shared-branch order is accepted.
120. **Shallow history fails closed.** A reader on a shallow clone cannot find the commit that added a candidate. It accepts no candidate and publishes nothing for that slot. After it deepens its history it accepts the same candidate every other machine accepted.
121. **Revocation right after publication.** The dispatch folder is published with a file for project P, whose cited sources were open to every bearer-token holder. Minutes later one cited conversation becomes private. The next `GET /work/projects/momentum/priorities` shows no purpose-review rating, date or reason for P, and the next suggestion pass does not use P's rating. The published folder is unchanged.
122. **Revocation during the fallback.** Today is an all-couldn't-check day, so S8 reads yesterday's folder. A source cited by yesterday's file for project Q narrows. For the rest of the 36 hours the register and the suggestion pass withhold Q's rating, while other projects in the same folder are still served. A file whose purpose record is not held on the serving machine is withheld too, and so is a file at the reader's `source` that has been removed, cannot be parsed, or has no `recordRef`. After the flag is turned off, the filter keeps withholding until the files age out.
123. **Support-only delivery.** In a window, a project ships only a schema change that the verdict call ties to its named on-purpose deliverable, with no substantial side-quest work. The verdict is `aligned` with `supportOnly: true`, the rating is `on-goal`, and the owner document says only support work shipped. On the second consecutive daily review like this, a trend finding is listed. A shipped item the call cannot tie to any of the project's deliverables is a side quest, and the verdict is `drifted`. A verdict call that records a set of predicates matching no value yields `couldnt-check (unclassifiable)`.
124. **The adjudicator is never a party.** A sampled assignment names the Chief of Staff as requester. It is adjudicated by the session bound to the standing project. On an agent with no session bound there, it is counted as unresolved, and the report shows it.
125. **`purposeReplyOf` never blocks a reply.** With the flag off, a reply through each instrumented path carrying a `purposeReplyOf` candidate is sent exactly as today and nothing is stamped or read. With the flag on and the capability gate not holding, the same. With both on and the server unable to verify the candidate, the reply to the owner is still delivered, with the failure logged.
126. **The current turn.** A message is delivered to a session, the parent records a turn-end capture, and then a second message is delivered. A reply now is stamped with the second message's id only. A session with no turn-end capture yet counts its turn from the session's start.
127. **One machine grows to two.** A pool of one has finalized slots for 27 and 28 Nov in its local store and written their markers. A second machine pairs. The holder records `purpose-pool` `several`, copies both candidates into the shared tree as `local-` files in one pushed commit, and runs no slot until that push is confirmed. The new machine accepts both copies through their markers and never finalizes either slot again. A `local-` copy for a slot scheduled after the `effectiveFrom` time, or with no matching marker, is rejected.
128. **Two machines shrink to one.** A pool of two with a git medium has accepted candidates for three slots. One machine is unpaired. The remaining machine, now a pool of one, reads those candidates and its markers before finalizing anything, never finalizes those slots again, and writes its next final as a candidate in the same tree.
129. **A revalidation answer from the wrong machine.** A held brief asks `purposeBriefCurrent` and an answer arrives signed by a machine that the freshly pulled lease does not name as holder. The answer is ignored, the entry stays `held`, and nothing is typed. The holder's own answer then decides.
130. **The revalidation-supersession metric.** Over a replayed week, held briefs superseded by revalidation are counted by reason, and the maturation evidence shows the count per reason beside the briefs handed off.
131. **The new machine takes the lease before the copy lands.** A pool of one finalized 28 Nov locally. A second machine pairs and takes the lease before the former single machine has pushed its `local-` copy commit. The new holder holds the lease but runs no slot. Once it holds both the `purpose-pool` `several` entry and the pushed copy, it runs its slots and never finalizes 28 Nov again. In a second run the former machine goes away before pushing: the new holder records 28 Nov as `unknown: unreplicated-local-final`, publishes no folder for it, reports the gap, and starts the next daily window at the end of the last published window. In a third run the former machine's push stays refused: the reason appears on the coverage route and the Chief of Staff gets one note.

## Frontloaded Decisions

- **F1. Schedule.** One full review at 21:00, window checks at 09:00, 13:00 and 17:00, and a model-free self-check every 3 hours, all in the frozen `config.timezone`. All are defaults the owner can move.
  - The window-check times are Echo practice; no owner words set them.
  - The only owner words on cadence are message 150685 ("I think your re-grounding check should happen every few hours"), cited for the self-check only.
  - The daily review rests on message 149884 ("It needs to be daily at least") and covers the whole period since the previous full review.
  - A run is skipped only when its eligible set is empty: no active project and no closed or paused project with trusted evidence of new work in the window. A failed evidence read means the run goes ahead.
- **F2. Rating mapping.** The result file carries both the reader's `rating` and the converged design's `verdict`, with the ordered mapping in §7. A drift that rests on in-progress side-quest work alone maps to `drifting`.
- **F2a. Direction evidence.** Verdicts use new in-progress items as evidence of direction only, fenced as untrusted: commits on open pull requests (new by patch id), unpushed worktree commits, and the project session's outgoing messages. Aligned and partly require shipped on-purpose work. Drifted may rest on substantial in-progress side-quest work when no on-purpose work shipped. "Substantial" has no numeric floor and uses two real-day anchors. Chat text still never proves delivery.
- **F2b. Requesters.** `purposeReplyOf` is S11's own reply link, for conversation tracing only, and Threadline's `inReplyTo` is left untouched. The server side of `telegram-reply.sh`, `app-reply.sh` and `POST /messages/send` stamps it only when exactly one message was delivered to the session in the current turn (since the parent's last turn-end capture); otherwise the caller may name a candidate the server verifies was delivered in that turn, or nothing is stamped. A failed candidate is dropped and logged, no send is ever refused over it, and stamping runs only under the flag and the capability gate. Threadline is not instrumented, and coverage names it as such. `requestedBy` is set only when a message item has a verified `purposeReplyOf` to a recorded request id (minted by the Chief of Staff and Momentum request paths, or at intake for owner messages) and the verdict call judges that the linked message actually asks for the cited work. It is never inferred, and commits never carry one. Whether to route a finding to its requester is the verdict call's judgment; where it goes is deterministic. Nothing is sent in observe mode. Coverage on 28 Nov is reported with missing links as unknown; graduation measures coverage per path on live traffic, with model disagreement reported apart from an error rate estimated from a weekly independently adjudicated sample that includes agreements, with sample size, unresolved count and interval.
- **F2d. Necessary support.** Support work must name the on-purpose deliverable it serves, or it is a side quest. Shipped support counts as on-purpose delivery, so a support-only window can be `aligned`; the verdict records `supportOnly`, the owner document says so, and consecutive support-only days are a trend finding. A window whose recorded predicates fit no value is `couldnt-check (unclassifiable)`.
- **F2c. Verdict precedence.** When several verdict predicates hold, a fixed order decides: `drifted` before `partly` before `aligned`, then a verified `not-started` before `no-delivery-observed`, with every predicate that held recorded.
- **F3. Quote matching and authorship.**
  - Only NFC and whitespace are normalized, and curly and straight marks do not match. Echo's prototype folds curly marks into straight ones; the built-in does not, and Project Alignment's review confirmed this.
  - Spans sit on word boundaries and are at least 5 words or the whole message, a chosen floor.
  - The sender comes from the origin machine's adapter record.
  - Every span in an owner message is "sent by the owner". It becomes his direction only with recorded contextual evidence of endorsement.
- **F4. Dated deliverables are Momentum nodes.** Confirmation is a node revision with `purposeDeliverableId`, a missed date is a node past target, and an unconfirmed deliverable's date is null in the result file. The converged design's "watch intake", "episode path" and "stage-keyed outbox" came from the held stall-prevention plan, which the parent folded into Momentum (parent F11). In this slice they are Momentum's nodes, stall path and outbox, plus the intake custody added here.
- **F4a. Tree check.** The daily review writes node-level `purpose-tree-mismatch` records. In dispatch mode the judge suspends done judgments on those nodes only. A mismatch is released by an agreeing change, by the Chief of Staff's acceptance with a reason, by the owner's card for an owner-approved plan item, or by expiry to the Chief of Staff after one daily cycle. On an owner-approved plan item, expiry ends only the suspension: the owner's card stays open, one card per node with no repeat notice, and the Chief of Staff cannot accept it. Mismatch outcomes are graded.
- **F5. Only the daily review publishes a result folder, once per slot.** A pool of one, counted as one paired machine in the registry, finalizes in its own lease store and writes a replicated marker. A pool of several needs a shared git lease medium with pushes on; without one it runs observe-only and publishes no folder. Finals are immutable candidates, one per writer at `purpose-finals/<slot-id>/<epoch>-<machine-id>.json`, each Ed25519-signed and alone in its commit, written under the `GitKeyedLeaseStore` contract, so a refused or unconfirmed push drops the commit and reverts the path. A reader accepts the first candidate in shared-branch order whose signature verifies against the holder and whose epoch equals the lease epoch in the tree of the commit that added it, and accepts nothing on a shallow history. A rejected candidate stays in the tree and never blocks the slot. When the pool grows, local finals are copied into the shared tree before any slot runs, no other machine runs a slot until it holds the `several` entry and that pushed copy, a slot the away former machine may have finalized unreplicated is recorded unknown and never finalized, and a marked slot is never finalized again. There is no change to the lease file and no new lease-store method. The lease repository is the agent's own state tree, not a CODEOWNERS path, so the layout is reviewed as ordinary code and needs no owner approval. Nothing that arrives later, including a claim that would tie the final's epoch, can overturn an accepted final, and a finalized folder is never replaced. The folder is named for the scheduled slot's local date, with the evidence window's endpoints stored separately; a repeated date after a zone change is coalesced into the next slot. In observe mode the folder goes only to the observe folder, and S8 is pointed at the dispatch folder only at dispatch cutover. Projects resting on restricted sources are left out of S8's input, and every published rating is re-checked for current source access each time the register serves it or a suggestion pass uses it.
- **F6. "Couldn't check" writes no result file,** and size is never a reason for couldn't-check. An all-couldn't-check day publishes a marker, and the owner is told that the previous day's verdicts are still being read.
- **F7. Cost.** The daily total is a hard ceiling. On Echo it sits under the owner's $50-a-day grant, as the parent's F7 holds. On other agents it is a per-agent default set through the maturation review or by the owner. Four components, with window checks on their own; the split is the Chief of Staff's judgment within the total. Calls run one at a time. Each is reserved first, and on a pool of several the call is submitted only after every other paired machine without a `machine-away` record has acknowledged the reservation; if they do not within 60 seconds, the pass makes no further calls. A successor counts every unsettled reservation as spent, so spend stays within the ceiling across a takeover.
- **F8. Owner surface.** One informational document per owner per full review, which never asks for a decision and never enters Needs-you. During the paired run it goes to Project Alignment. The summary goes to the feed, and pushing it is governed by the new `purpose-review` category, off until the owner turns it on.
- **F8a. Templates and lifecycle.** Briefs and cards are built from fixed templates. Verified direction spans are kept apart from the reviewer's note, which is labelled and capped at 600 characters. Merge proposals are held decisions because a merge cannot be undone. Close proposals are held decisions as a judgment floor of this spec's own: only the owner can approve one, even though a closed project can be reopened. Pause, resume, rebind and split follow the recorded role and are reported, not asked. Briefs are one per audience.
- **F9. Standing project.** `standingProjectKey` holds a project's `conversationKey` (Echo: `telegram:149855`, set in retirement step 0). A resolved key's project gets its own result file, rated from the self-review when a session is bound and from the health checks otherwise. A set key that does not resolve registers nothing and fails the health check. An unset key registers a project with no conversation, server-computed health checks and no result file of its own. No new topic is created for any agent, and the zero-projects skip does not count the standing project.
- **F10. Ownership.** Project Momentum builds S11, including the sentinel slice, the Claude Code receipt, the validator-context change and the notification category. Project Alignment reviews S11, remains the reference behaviour until cutover, and owns the `project-wall-idle-check.py` change. The CMT-2422 carrier text, whose excerpt is cut off mid-word and names Project Alignment as owner, is being corrected by the Project Momentum session.
- **F11. The reader is unchanged.** Projects bound to non-Telegram conversations get verdicts and owner-document entries but are not read by Momentum's suggestion pass. The reader's fallback to the previous day's folder on an all-couldn't-check day is also kept. Reader support for both is tracked as its own commitment, opened by the Project Momentum session.
- **F12. Echo-only checks stay Echo's.** The rule 7 sample and the private-detail scan are not part of the purpose review and stay in Echo's daily job.
- **F13. Result files map through the binding.** Only the first `origin` entry carries `topicId`, and its value comes from the project's bound conversation. Each quote's real location is in `sourceTopicId` and `sourceConversationKey`. The prototype's files are misread by the reader only in principle today, because the reader isn't switched on (§7).
- **F14. Coverage decides couldn't-check.** An offline peer whose committed records for the window the lease holder holds in full does not block a verdict. Only incomplete coverage does, and every verdict records its coverage. A new holder resumes a slot only after the complete-read gate, which a `machine-away` record satisfies up to the away holder's last replicated entry.
- **F15. Delivery.** Briefs reach the intake only through the router-only `MeshRpc` command `purposeBrief`, authenticated by the envelope's signature and single-use nonce (never the lease nonce, which `refresh` rotates), and only from the machine the receiver's freshly pulled lease names as holder; the minimum-build fence treats brief intake as an authority command and the two lookup verbs as reads; a refusal is an explicit failure and the sender retries with the same brief id. S11 keeps its delivery rows in its own SQLite file, `purpose-delivery.db`, never in the shared inbound delivery store, so it never blocks version rollback. It runs its own transcript match for Claude Code and Codex, so it does not depend on Stage B; an intake that cannot track the destination refuses the brief with its reason. The delivery row is written first, keyed by brief id, and custody is committed second, with boot reconciliation between the two files. Just before `handoff-started`, the receiving machine runs the stuck-terminal check and revalidates the brief with the current holder (`purposeBriefCurrent`, whose answer counts only when signed by the holder its freshly pulled lease names): a change in epoch, ownership, audience access or direction revision supersedes it. A `held` or `held-budget` brief is superseded at the next slot's scheduled time. Deduplication is on the brief id alone. Custody closes at hand-off or its time limit, and the replicated receipt (`consumed` or `responded`) only upgrades a brief to delivered. An ambiguous hand-off is reconciled against the destination transcript, and otherwise stays `unknown` and is never re-submitted. Stranded Codex drafts are handled by the existing sentinel, once the `MessageDelivery` path records their marker.
- **F16. Pull request credit comes from worktree readings.** Readings are written every slot and immediately before a linking opener pushes, storing every commit id reachable since the baseline and whether each was pushed. An accepted link (its head commit held unpushed in a reading bound to the same project, within 10 minutes of the forge's `createdAt`, before link-free credit settled) settles credit for good, so no project can take another's credit by linking first. Without a link, the earliest bound reading that held the head commit while unpushed wins, and that credit is frozen once settled. A tie, or no qualifying reading, means `unattributed`. Commit lists start at the merge-base and are capped at 500 per entry, with truncation recorded as incomplete coverage. Commits made and pushed between two readings are measured as a graduation metric rather than caught by a push-time hook.
- **F17. Only new work counts in a window:** a commit counts only if its patch id is not in the previous baseline's set, and a lease holder with no checkout records pull request evidence as couldn't-check. The daily window covers the whole period since the previous full review.
- **F18. Records stay under the line cap.** Large evidence is stored as references plus scrubbed 64 KB pages, each carrying its referencing record's access scope, with that scope inside the page's hash. Every lease-holder record carries its lease epoch, and every self-describing record must match its origin.
- **F19. Observe mode changes no live behaviour.** Every consumer of a shadow record is gated on `dispatch` mode: no brief, card, stall hand-over, done-judgment suspension, lifecycle action or Chief of Staff request happens in observe mode.
- **F20. Access is enforced at use, not only at publication.** `purposeReviewAccessFilter` re-checks every cited source's current access whenever the priority register serves a rating or a suggestion pass uses one, and withholds the rating when access narrowed or the record is not held. The reader is unchanged; its two consumers each gain one call.
- **F21. Commits never seen unpushed.** The default is that no push-time reading is built. Openers that make the link call read before they push. Credit for other openers stays `unattributed` and is never guessed. The paired run measures the share of pull requests first seen already pushed and reports it as a graduation metric. If that share is high, the maturation review decides whether to add a push-time reading as its own slice. Nothing in this slice waits for that decision.
- **F22. Close is a held decision.** The default is that every close the review proposes is held for the owner's approval. This is the spec's own floor; no logged owner message reserves closing. Before dispatch cutover the owner is asked once, on a decision card (see the completion list), whether to keep the hold or let the Chief of Staff close projects the review finds abandoned. The hold stays in place until he answers, and his answer is recorded as the setting.

## Accepted gaps

These are left in the design on purpose, each with a floor that holds while it stays open. They are carried into the convergence report's Left behind list.

1. **Commits made and pushed between two readings.** Such a commit is never seen unpushed, so its pull request is `unattributed`. Floor: credit is never guessed; the unattributed rate and the first-seen-pushed share are graduation metrics per machine; a push-time reading is a maturation-review decision (Open question 1).
2. **Unmarked pasted text with no stored original.** No marker can detect it. Floor: such a span is "sent by the owner" and never becomes direction without recorded endorsement (§4).
3. **Codex drafts without a marker.** The sentinel leaves them alone. Floor: the framework-aware submission path on main records a marker for new Codex submissions, and S11 leaves recovery to that path (§6).
4. **A provider charging more than the per-call ceiling.** The spec cannot stop a provider charging more than 30 cents for one call. Floor: groups are split to stay under the ceiling, every call is reserved and visible to any successor first, and a provider charge above the reservation is recorded on the slot record as an overrun, so it is visible rather than silently absorbed (§12).
5. **An owner document already delivered is not withdrawn.** `purposeReviewAccessFilter` withdraws ratings from the register and the suggestion pass at once, and held briefs are revalidated, but an owner document already rendered for someone who later loses access stays in that person's documents. Floor: a document is rendered only for people with access at render time, covers only projects they own or share, and the next full review's document omits anything they can no longer read (§3, §10).
6. **Threadline replies are not instrumented.** Floor: Threadline items always read "no requester recorded", and coverage names Threadline as uninstrumented (§5).

## Open questions

*(none)*

## Amendment after PR review (Project Alignment, 29 Nov 14:52)

Project Alignment, the session whose hand-run method this slice replaces, reviewed PR 4146 and asked for four changes before cutover. Each is built in the same pull request, under the same switch (`projectMomentum.purposeReview.builtin.enabled`), the same capability gate and the same observe-first rule. Nothing here sends, wakes, closes or reprioritizes anything; every change is a signal or a refusal.

### A1. Busy-drift evidence from every source the prototype reads

The prototype's digest (`purpose-check-digest.py`, lines 52 to 111) reads four sources: pull requests updated in the window, the project's own topic posts, the check-ins the session sent, and the recorded next step. The built-in read only topic posts. It now reads three more direction sources, all direction evidence only (§5), never delivery and never a requester:

- **Open pull requests.** The lease holder lists the forge's open pull requests once per window through the same `gh pr list --json` path as the merged read, with a limit of 1,000; a list that comes back at its limit may have been cut and is unknown, never complete (Instar had 331 open pull requests on 29 Nov, past the 200 first used). A pull request is tied to a project only by machine-written facts (§6): a `purpose-pr-link` record naming the project, or a worktree reading bound to the project that held its head, or any commit now on it, unpushed. Readings that tie it to two projects tie it to neither. Its commits since the merge-base and their patch ids come from the holder's own checkout through the read-only worktree runner (`purposeWorktreeGit`), cached by pull request and head. At most the newest 50 commits per pull request get a patch id; a longer one is recorded as partial coverage. A git call that timed out is a failed read, never "no checkout". New-by-patch-id commits are in-progress items, exactly as §5 already specifies; an unchanged pull request is earlier context.
- **Session-to-session messages and Chief of Staff check-ins.** Read from this machine's durable message store (`<state>/messages/store`), every envelope, not the newest 200 the prototype's inbox read sees. A message counts for the project when this agent's session bound to the project's conversation sent it (the running session's name and id, and the session names on the project's own topic posts). Each item names its recipient (the Chief of Staff, another session, another agent), so the verdict call can class relays and routing for other projects as side quests.
- **App-bound projects.** Their topic history is not read by this review. That is now reported, not returned as an empty list.

**Unknown is never empty.** Every direction source answers one of three ways: a complete read (which may be empty), a failed read (the project is couldn't-check, as before), or `unknown` with a reason. `unknown` covers an app conversation's posts and session messages, the session messages of a conversation another machine owns (for that project only: the store is per machine, §Multi-machine posture), an open-PR list cut at its limit, and a source not wired on this machine. Two cases are deliberately not unknown: a project with no running session and no named session on its topic posts is a known-empty read (no session existed that could have sent anything), and an unreadable envelope in the store is reported by name and skipped, so one bad file never blanks every project. An unknown source is listed on the verdict's coverage and in the prompt ("not read, unknown, never empty"). While any source is unknown, a verdict that rests on absence (`no-delivery-observed`, `not-started`) is not given: the value is `couldnt-check (source unknown: ...)`. Verdicts that rest on what was seen (`aligned`, `partly`, `drifted`) still stand. A forge list that fails, or a tied pull request whose commits cannot be read, is a failed read; a head the holder's checkout does not hold is "couldn't check (no checkout)" (§5).

### A2. A project's own commitments are on purpose

Open commitments bound to the project (CommitmentTracker records whose `sourceConversationKey` is the project's conversation, or, without one, whose `topicId` is its topic) ride on the project's facts as on-purpose deliverables with ids `cmt:<id>`. The prompt lists them, and the call names the commitment an item serves. In code, necessary support naming one of the project's own open commitments stands (as for any named deliverable). A `cmt:` tag never overrides the call's explicit side-quest class, and a tag naming a commitment that is not the project's own open one gives no credit: that item is a side quest. "Substantial side-quest work" with no item classed a side quest fits no value and is `couldnt-check (unclassifiable)`, never `no-delivery-observed`. Commitment text is scrubbed before it enters a prompt or a record. The list is read fresh every slot and never carried on a cached purpose record, so a commitment closed since the last slot drops out even when none remain. This closes the 29 Nov false positive, where Engine's CMT-087 work was flagged as drift. A tracker that cannot be read is reported through the degradation reporter, and the slot treats its commitments as unknown (below).

**Commitments unknown is never empty.** The commitment read has three outcomes: a list (which may be empty), unknown because the tracker returned null or threw (both reported), or unknown because no tracker is wired on the machine. Unknown rides on the facts as `commitmentsUnknown` with its reason, read fresh every slot like the list and never cached, and the prompt says the list was not read. While it is unknown the verdict is never `drifted`, because drift is the one value an unseen commitment could undo: it falls to `partly` when that predicate also held, and otherwise to `couldnt-check (commitments unknown: ...)`, which is unranked, sends no drift brief and is never a worsened verdict. `commitments-unknown` is held beside every verdict given while the list is unread, the drift predicate is kept as `drifted-unconfirmed`, and the reason is written into the verdict's coverage (`coverage.commitments.unknown`). Values that do not rest on drift stand, `partly` included (an unseen commitment could only make it `aligned`), but no side-work finding from such a slot is acted on: no requester brief, Chief of Staff request or "pulled off its purpose" owner line, and no "worse than yesterday" or "side work grew" trend. A thrown tracker message is scrubbed before it is recorded.

### A3. `unreachable` is its own verdict

A new verdict value, `unreachable`, sits apart from `no-delivery-observed` (a quiet session) and `drifted`. It is given only when the project's bound session could not be reached at slot time and the window holds no evidence item of any kind. "Could not be reached" needs positive evidence: the machine that owns the conversation has a `machine-away` record, or the session is listed on its own machine but its process is gone. A session owned by another live machine, or with no session running, is "not known", never unreachable. A reach probe that throws is "not known" and reported. With any evidence item the items decide as usual, and `session-unreachable` is recorded among the held predicates. Precedence: after couldn't-check and the registry lifecycle, before every evidence-based value. Its rating is `unconfirmed` (or Momentum's own `stalled` or `blocked`, by the unchanged mapping), it sends no brief, the owner document says "its session could not be reached", and the next window re-checks it (it joins the flagged set).

### A4. Comparison with the prototype before cutover

**Recording.** In observe mode only, each completed daily and window slot's verdicts are compared with Project Alignment's verdict files (`<folder>/purpose-check-*/<slug>-verdict.md`, read only: a listing and file reads, nothing written, moved or renamed). The folder is `projectMomentum.purposeReview.prototypeVerdictsDir` when set (a relative path resolves against the project directory), and otherwise the default `.instar/state/handoffs/project-alignment` under the project directory whenever it holds check folders. Nothing depends on that setting being made. Each comparison is one `purpose-outcome` row of subject type `prototype-comparison`, under the project's key, carrying both verdicts and the file it read, written once per slot and project through the gated writer, so it replicates like every other S11 record.

**The match rule.**
1. *Pairing.* A date-only folder (`purpose-check-YYYYMMDD`) pairs with the daily slot of that date. A timed folder (`purpose-check-YYYYMMDD-HHMM`, local time) pairs with the window slot scheduled nearest to it, within 90 minutes; outside that it pairs with nothing.
2. *Project.* The folder's `<slug>-activity.md` first line names the topic (`(topic NNN)`); the project is `telegram:NNN`.
3. *The prototype's verdict* is the first verdict word on its section-3 line ("3. Verdict: ..."), or on the next non-empty line when that line is only a heading. A file title such as "# Verdict: increasing-throughput" is never read as the verdict. Words: aligned, partly, drifted, idle, blocked, not started, unreachable, finished, paused, closed. All 52 verdict files the prototype wrote on 28 and 29 Nov parse under this rule.
4. *Classes.* Both sides map to aligned, partly, drifted, quiet, unreachable, finished, paused or closed. Quiet is S11's `no-delivery-observed` or `not-started`, and the prototype's idle, blocked or not started. Same class is **agree**, a different class **disagree**. An S11 `couldnt-check` is *not comparable* and is never counted as agreement; so is a prototype file with no verdict word.
5. *Late files.* A pair whose folder or file has not appeared 6 hours after the slot ended is recorded *not comparable (no prototype verdict)*; before that it is retried on the next tick. A folder that cannot be read whole (its listing fails, or a file in it exists but cannot be read, which is reported) is unknown: nothing in it is recorded that tick, past the grace period or not.

**The cutover gate.** `PurposeCutover` now refuses cutover until the graduation evidence holds, read from the replicated records so every machine reaches the same answer:
- at least **7** completed daily reviews (`graduation-daily-reviews`);
- at least **21** completed window checks (`graduation-window-checks`);
- on an agent with a prototype (`retirePrototypeDir` set, `prototypeVerdictsDir` set, or verdict folders present at the default path): a verdict folder to read (`comparison-not-configured`), at least **30** comparable pairs (`comparison-too-few-pairs`), and agreement of at least **80%** over comparable pairs (`comparison-below-threshold`). Only an explicit `projectMomentum.purposeReview.prototypeComparison: 'none'`, a deliberate owner or operator setting, waives the comparison; no other value does, and a default-path listing that fails for any reason but absence counts as present (the gate fails closed).

The threshold is 80% because the two methods differ on purpose in one known place (§5: the built-in never reads a session's screen, so a busy-looking screen with nothing shipped or sent reads differently), and the prototype's verdicts are themselves a hand-written judgment rather than ground truth; demanding near-identity would gate cutover on the prototype's own variation. Below 80% the disagreements are read and resolved first. An agent with no prototype anywhere needs only the slot counts. Each refusal leaves the review in observe mode and raises one Chief of Staff note; the coverage route shows the evidence (`graduation`). These numbers gate cutover and do not replace the maturation review's judgment (§Maturation plan): meeting them makes cutover possible, never automatic.

**Multi-machine posture.** Unchanged in kind. The comparison runs on the lease holder, reading the holder's own copy of the prototype folder; a holder with no copy records nothing and the gate stays shut. The open-PR read uses the holder's checkout; session messages are read from the holder's store only for conversations the holder owns, and are `unknown` for the rest. The new record fields and the `prototype-comparison` subject type ride the same capability gate, so no machine writes them until every pool machine runs this build.

### Replay cases added

132. **Unknown is never empty.** An app-bound project, and a project whose session messages are kept on another machine, have nothing else in the window: each is `couldnt-check (source unknown: ...)`, never `no-delivery-observed`. The same project with a shipped on-purpose pull request is `aligned`.
133. **Commitment work is on purpose.** Engine's window holds only messages about the embedding-feeder fix it tracks as its own open commitment CMT-087. The call classes them side quests tied to `cmt:CMT-087` and calls the work substantial: the verdict is `no-delivery-observed`, never `drifted`. The same work tied to another project's commitment is `drifted`.
134. **Unreachable.** A project whose owning machine is marked away has no evidence item in the window: the verdict is `unreachable`, with no brief. With a substantial side-quest message the verdict is `drifted` and `session-unreachable` is held.
135. **Reach probe failure.** A reach probe that throws reads "not known", is reported, and never gives `unreachable`.
136. **Comparison recorded.** A 09:00 window slot pairs with `purpose-check-20261129-0900`; one project agrees, one disagrees, each recorded once; a missing file waits out its 6-hour grace and is then recorded not comparable; nothing is recorded in dispatch mode or without a configured folder.
137. **Cutover refused on graduation evidence.** Refused with 6 daily reviews, with 20 window checks, with 29 comparable pairs, and at 23 of 30 agreeing; performed at 24 of 30 (80%). Forty not-comparable rows never count as agreement. A prototype with no verdict folder configured is refused; an agent with no prototype needs only the slot counts.
138. **Substantial with nothing classed a side quest.** The call says the window's side-quest work is substantial but classes every item on purpose (one tied to the project's own commitment): `couldnt-check (unclassifiable)`, never `no-delivery-observed`. An explicit side-quest class tagged with the project's own commitment stays a side quest.
139. **Default-path prototype, config unset.** An agent with no `prototypeVerdictsDir` and no `retirePrototypeDir` whose project directory holds `.instar/state/handoffs/project-alignment/purpose-check-*` folders is gated on the comparison; only `prototypeComparison: 'none'` lifts it.
140. **Commitments unknown.** A project whose only evidence is side work, with its commitment tracker returning null, throwing, or not wired, is `couldnt-check (commitments unknown: ...)` with `commitments-unknown` held and the reason on the coverage, never `drifted`; drift beside `partly` gives `partly`. The same project with a readable, empty commitment list is `drifted`.
