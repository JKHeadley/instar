# Convergence Report — One project list, read-only first: the project roster shadow inventory

## Cross-model review: codex-cli:gpt-6.2-astra

A GPT-family reviewer ran through the agent's Codex CLI in every round: rounds 1, 2 and 3, plus a confirmation read of the final revision. Gemini was not signed in, so it did not take part. The Standards-Conformance Gate ran on every round.

## ELI10 Overview

Instar keeps two lists of projects that were never made to agree. The project list holds project records, and the Chief of Staff's list holds the conversations it checks on. On 28 November they shared only 5 of their projects. Justin said yes to having one project list. Merging the lists safely needs evidence first, so this spec adds a view that only reads. It lines the two lists up and labels every project and conversation: on both lists, on only one, in conflict, damaged, could not be compared, or could not be checked. It changes nothing. Nothing is allowed to act on it, and only the agent's own master key can read it.

Once a day, the machine that runs the Chief of Staff can also record which items disagree, in a small local file. Over time that shows which problems appeared, stayed and went away. That record stays off until it has been tried on Echo, the development agent. Once it has matched an independent check for three complete days, the actual merge into one list gets its own spec. The merge is tracked from the day this spec merges.

The main trade-offs are these. It is owner-only for now, because projects have no per-item sharing records yet. And it reports "could not be checked" rather than guessing whenever either list fails, changes mid-read, or lives on an unreachable machine.

## Original vs Converged

- **Access.** The first draft let team members see rows through "the same access check the project list uses". Reviewers showed that no such check exists: the project list checks only the master key. A member view would also have leaked private projects through rows that disappear. Now only the master key can read it, which A1 requires until projects have grant records.
- **Reading the Chief of Staff's list.** The draft would have read it through a summary that answers an empty list when it fails, which turns every project into a false "missing from the Chief of Staff's list". It now uses a complete read that says "could not read". The project list gained a status check of its own, because today it also swallows a corrupt file and returns an empty list.
- **What gets compared.** The registry also holds about 1,000 tasks, so the view now reads projects only. Slack, app and other non-Telegram chats count as "can't compare", not as defects. A project link inside a Chief of Staff binding is checked as well, which catches links that point at the wrong project.
- **Machines.** The project list lives on each machine separately, so the answer always comes from the machine that runs the Chief of Staff. A forwarded request is never forwarded twice, and an unreachable or stale machine gives "could not be checked".
- **The daily record.** It was first a new kind of entry in the shared coherence journal, which is off on most agents. It then became a new record type inside the Chief of Staff's replicated history. Round 3 found that older machines reject unknown record types and stall all Chief of Staff replication, so it is now a local file beside the project list it describes, read across machines on request. It has chunking, a checksum, rules for which run wins a date, and rules for how a problem is recorded as appearing, persisting and going away.
- **Closing the loop.** The merge that delivers "one project list" now opens as a tracked commitment when this spec merges, with dated check-ins. It no longer waits for graduation.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|-----------|-----------------------|-----------------|-------------|--------------|
| 1 | security, scalability, adversarial, integration, decision-completeness, lessons-aware, cross-model; gate 4 flags | 38 | 30 | owner-only; complete roster read; eight classes; holder answers; dedicated daily record; nothing acts on rows |
| 2 | all seven; gate 8 flags | 28 | 25 | registry read status; projects only; multi-service keys; per-class source needs; forward-once; record moved into the Chief of Staff stream; merge commitment at merge |
| 3 | scalability 2, integration 1, decision-completeness 3, adversarial 1, lessons-aware 2, cross-model 4; security 0; gate 9 flags | 13 (one replication-safety finding, raised by four reviewers) | 24 | daily record moved to a local file; synchronous cache fold; row-forming rules; seeded transition test; dated commitment check-ins |
| confirmation | cross-model 4 | 4 | 1 | per-row pairs in the record; rows created only by live records; failed-lookup state; eligibility before ranking |

Standards-Conformance Gate: ran in every round (4, 8 and 9 flags, folded into the round's findings).

## Proportion

Tier 1 (reversible): the route is read-only, the record is local and off by default, and a revert leaves nothing behind. The spec is about 230 lines. It used the full three-round cap plus one confirmation read. ⚠ That is heavy for a small read-only change. The weight came from foundation facts that each round uncovered in the code: silent empty reads in both stores, a missing access model, and a replication stall. They are not wording iterations, but the effort is out of line with the change size and is recorded as such.

## Left behind

- Projects closed in the Chief of Staff (`closedRosterMatch`) are not shown. `boundProjects` drops closed bindings, and the merge can read them itself.
- A one-line agreement count in the Chief of Staff's daily note, for the owner. Left out to keep this step invisible; it goes with the merge spec.
- Rate-limit numbers for forwarded calls follow `/standdown`'s existing limiter, without new tuning.
- The 300-character goal cut is a display bound, disclosed through `goalTruncated`, with no further derivation.
- Fixed-limit questions the standards gate raised that the reviewers cleared as floors or evidence thresholds: retry once, the 3-second timeout, three complete runs, the UTC date, and 4 MB with 4 archives. Each fails safe to "could not be checked" or gates nothing.
- The fleet keeps the daily record off after graduation. Turning it on is a separate later decision, so the default is unchanged rather than left unknown.
- Foundation issues found and routed, not fixed here:
  - the Chief of Staff stream's unknown-record-type replication stall (CMT-2419, PR by 1 Dec);
  - the stream's 64 MB complete-read ceiling (CMT-2420);
  - registry write fencing across machines (CMT-2393).
- Various wording points already folded in, such as error reason codes, the awareness entry's format and the migrator location.

## Full Findings Catalog

The full per-reviewer findings, with code references and the disposition of each, are kept with the work at `.instar/state/handoffs/project-alignment/grouping-20261128/roster-inventory-r1-findings.md`, `roster-inventory-r2-findings.md` and `roster-inventory-r3-findings.md`. The decisive ones:

- **Round 1.**
  - Two reviewers found that `projectsSummary()` returns `[]` on failure (`ChiefOfStaffLoop.ts:675`). Resolved: complete read.
  - Four found that `GET /projects` has no per-item check (`routes.ts:26768`). Resolved: owner-only.
  - Integration found the roster is replicated and read locally, and that the registry is machine-local. Resolved: the holder answers.
- **Round 2.**
  - Adversarial, integration and lessons-aware found that `InitiativeTracker.loadFromDisk` swallows a corrupt file (`InitiativeTracker.ts:570-599`) and that `list()` returns tasks. Resolved: `readStatus()` plus a projects-only read.
  - Adversarial found that Slack and other keys are valid (`ChiefOfStaffStore.ts:136`). Resolved: `not-comparable`.
  - Integration found that a replicated kind needs a per-store sync switch (`ReplicatedRecordEnvelope.ts:570`). Superseded in round 3.
- **Round 3.**
  - Integration, decision-completeness, adversarial and lessons-aware found that an unknown `recordType` inside `chief-of-staff-record` fails `chiefOfStaffRecordStoreSchema.validate` (`ChiefOfStaffStore.ts:252`). An older applier then marks the stream suspect (`JournalSyncApplier.ts:517-528`), which stalls replication. Resolved: local file; the existing hazard is routed to CMT-2419.
  - Scalability found that `CreationPlacementSnapshot` answers unknown on a miss. Resolved: synchronous fold.
- **Confirmation.** Codex found four reader-correctness gaps (per-row pairs, row creation, failed-lookup state, run eligibility). All resolved in the final text.

## Convergence verdict

Converged at the round cap (3 rounds plus one confirmation read). The confirmation read's design findings concerned how the daily history is read. They were concrete and cheap, so they were resolved in the spec rather than left behind. No safety, security or data-loss finding remains open: the one such finding, the replication stall, was removed by design, and its pre-existing occurrence in the Chief of Staff stream is routed to its own tracked fix. The items above are left behind. The spec is ready to approve and build.
