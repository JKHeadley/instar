# Convergence Report — Orders come back

**Spec:** [docs/specs/orders-come-back.md](../orders-come-back.md)
**Slug:** `orders-come-back`
**Converged at:** 2026-12-05 (Pacific), at the Tier 2 cap
**Iterations:** 6
**Final-round design findings:** 5 (1 internal, 4 cross-model), each fixed in the spec after the round and accepted at the cap; not re-reviewed (see Convergence Verdict)

**Cross-model review:** codex-cli:gpt-6.2-astra ran in all six rounds and returned SERIOUS ISSUES every round, with four design findings in each of rounds 3 to 6. Gemini was not signed in on this machine and did not run. Readers should weigh that the outside model never returned a clean verdict.

## ELI10 Overview

When one part of an agent tells another part to do something by a date, nothing today brings that order back if the date passes. An audit of nine days of work found 36 such orders: five were done, eight vanished, four sat "pending" past their dates, and three were set aside for a good reason and later ordered again as if new. This spec makes an order a real record the moment it is given, reminds the part doing the work just before the date, restarts that part if it has stopped, and gives the part that gave the order a short list every morning of what is late, until each item is done, re-dated with a reason, or cancelled with a reason.

Five smaller pieces sit on the same record: setting work aside needs a date to look again; earlier decisions on the same subject are shown at the moment of deciding; each project's goal number is counted by the server on its own timer, so a pause cannot stop the count; a weekly independent review names what a project treats as fixed and turns the best three questions into orders; and the Chief of Staff is shown when one session carries both the emergencies and the long-term work.

Trade-offs: the person is never sent internal late orders (missed work is picked up, not reported). Orders given in plain words are recorded as unconfirmed only when the server can read a time in them; other phrasings are counted weekly, not caught. A stopped session can be restarted only for Telegram-topic conversations today, because no start path exists yet for app or Slack conversations.

## Original vs Converged

- **Orders used to share the person-facing "your promise is late" path, with a carve-out.** After review, an order never carries a person's conversation at all, so every person-facing path, on main, in open PR 3833, and in any older version after a rollback, ignores orders by construction. Why: a carve-out would have to be repeated in every version of that path, and one miss tells the person about an internal order.
- **The daily check used to ride the existing reminder timer.** After review it has its own timer and its own on/off switch. Why: that reminder is switched off on the fleet and set to send nothing on the development agent, so the feature would never have run where it mattered.
- **A hint used to remind senders to record orders.** After review, giving an order is one call that records and then sends it, and a dated order written in a plain message is recorded automatically as unconfirmed (expiring after a week if never confirmed). Why: a hint relies on memory, and memory is what lost seven of the audited orders.
- **Overdue orders used to be listed only.** After review, a stopped assignee is restarted (once a day at most, never during a quota pause or an owner's pause). Why: the operator's standing direction is that missed work is picked up, not reported.
- **One machine per conversation was chosen by an existing election.** After review, only the machine holding the agent's writer lease sends and starts anything, and nothing new depends on cross-machine replication. Why: the election is off on the fleet, where it lets every machine speak, and new replicated record types are off there too.
- **The goal number lived on the project binding, collected by any script.** After review it is its own record, collectors are limited to a fixed folder with a recorded fingerprint, and they run on the server's timer, which a quota pause does not stop. Why: rewriting a binding breaks its identity, and an arbitrary script path on a shared record could be set by any caller.
- **The three owner questions were open.** After review they are frontloaded decisions with settings; the Chief of Staff shows them to the operator once.

## Experience fit

Source: the operator's question of 4 December 2026 and approval of 5 December 2026 (paraphrased in the spec's origin line; exact references kept agent-locally because the repository is public). The operator wants ordered work to come back by itself, so the operator is no longer the one who has to ask. This falls under *The User Experience Is the Product* and *The Agent Carries the Loop*.

Ordinary journey: one call records an order. The assignee hears within seconds and again just before the date. Once the date passes, a stopped Telegram-topic assignee is restarted after the same reality checks a normal restart gets. The issuer gets one short morning list until each order is closed. Items set aside come back on their date. The operator is neither asked nor told.

Contrasting cases, all reviewed and fitting:
- When the machine that stores orders is down or mid-update, a new order is saved locally and adopted later, never lost.
- A change to an order stranded on an offline machine gets an honest refusal naming that machine.
- A second order on the same pull request waits at most a day, never past an hour before its date, and always reaches the worker with the earlier decision attached. A match on project alone is never held.
- On an agent with no Chief of Staff, late orders stay with the worker and never reach the owner.

Evidence limits: nothing yet measures orders captured against orders given, or how often the operator still has to ask. The weekly count of messages with no order id is a partial stand-in, and the throwaway-agent live proof shows the mechanism works, not that asks fall. App and Slack conversations cannot be restarted yet.

Disposition: fits. No new constitutional obligation is needed.

## Iteration Summary

| Iteration | Reviewers who flagged design issues | Design findings | Precision findings | Spec sections changed |
|-----------|-------------------------------------|-----------------|---------------------|-----------------------|
| 1 | security, scalability, adversarial, integration, decision-completeness, lessons-aware, cross-model (codex) | 52 | 34 | Rewritten: shared design, all six proposals, decision points, fixed limits, posture, frontloaded decisions; new Confirmed on main and One deadline lane |
| 2 | all paired reviewers, cross-model (codex) | 18 | 17 | Single sender, merged-read storage, unconfirmed-order expiry, creation crash recovery, continuation-only history, pickup bound to `spawnSessionForTopic`, frame-review overflow kept |
| 3 | security+adversarial, scalability+integration, cross-model (codex) | 8 | 19 | Ownership checks on pickup, one-writer storage with fan-out reads, creation outbox, ordinary holds read, prior decisions before dispatch, project key |
| 4 | all three paired reviewers, cross-model (codex) | 11 | 18 | Ownership-claim answer mapping, local write when holder unreachable, signed `order-write` verb with one hop, narrowed notice hold, coverage field, derived order ids, frame-review issuer |
| 5 | security+adversarial, scalability+integration, cross-model (codex) | 6 | 19 | Copy merge rule, coverage over authoritative stores, hold ends before the date, rolling-update fallback, retry-safe mutations |
| 6 | security+adversarial, cross-model (codex) | 5 | 13 | Adoption marker, deterministic replay, unwindowed exact-ref lookup, protected frame-review authorship, idempotent weekly run; precision sweep (history events, fixed limits, three creation paths) |

Reviewer setup: round 1 ran six separate internal reviewers; rounds 2 and later ran the same six lenses as three paired reviewers (security + adversarial, scalability + integration, decision-completeness + lessons-aware), each with both templates. Internal reviewers ran on the authoring session's model (Opus 5.5). Standards-Conformance Gate: round 1 ran (5 flags, one of them an artefact of the gate truncating its own input); round 2 ran (5 flags); round 3 ran (5 flags); round 4 ran (5 flags); round 5 ran (4 flags); round 6 ran (5 flags). Recurring gate flags and their disposition: (a) attribution to the operator without a checkable pointer in the repo: accepted, because the repository is public and the pointers are kept agent-locally; (b) records written on one machine are unreadable while that machine is offline: accepted and made visible in every list's coverage line, the same limit promises have today; (c) start ownership at fire time: answered by the wake sequence and reality checks before any start; (d) the three-attempt send cap: kept as a duplicate brake, since the next day's key is fresh and the list stays available by pull; (e) in round 6, Documents Stand on Their Own: the plain overview is a separate file by the authoring rule for this spec. Gemini was not signed in on this machine (gemini-not-authed); Codex (gpt-6.2-astra) ran every round.

## Full Findings Catalog

Round files, kept agent-local because the repository is public: r1-security.md, r1-scalability.md, r1-adversarial.md, r1-integration.md, r1-decision-completeness.md, r1-lessons.md, r1-codex.md; r2-security-adversarial.md, r2-scal-integration.md, r2-decision-lessons.md, r2-codex.md; and the same three paired files plus a Codex file for each of rounds 3 to 6. Each lists severity, class, section, finding and recommended fix; the resolution of each is the spec revision that followed (spec-r1.md to spec-r6.md and spec-final.md snapshots).

## Proportion

Tier 2 spec, about 10,000 words, 6 rounds of a cap of 6. Six proposals in one spec made the review long; proposal 1 builds first and alone.

## Left behind

- **Round 6 design findings, accepted at the cap and fixed after the round without re-review:** adoption-marker lifecycle; deterministic replay of merged events; unwindowed exact-ref lookup on peers; frame-review authorship protected rather than issuer identity; idempotent weekly run. Queue: the proposal 1 pull request's own review covers the first three; the proposal 5 pull request covers the last two.
- Precision left open: the `followThrough` config name sits next to similar names; the session-start fetch needs a stated timeout; line 211 still cites the replication-only merge functions; the fan-out read limits are not named as numbers; the test list is missing several named cases (per-answer ownership tests, holder-down two-machine test, lease-holder-A topic-owner-B); "signed peer read" should read "bearer read"; a tie-break for equal-time closing events. Queue: fixed in the proposal 1 build.
- Related-work entry: the check-in reminder is reused for its timer and single-flight pattern, not its machine-local ownership; the entry's wording is corrected in the build pull request.
- No start path exists for app or Slack conversations. Owner: the session-lifecycle owner; listed as a follow-up in the spec.
- Agent-side grouping scripts that merged past a hold. Owner: the pipeline project.
- The defect that `hardDeadlineAt` never expires a commitment (`CommitmentTracker.ts:368`, `PromiseBeacon.ts:1125`). Owner: the commitments owner; routed separately.

## Convergence Verdict

Stopped at round 6, the Tier 2 cap. The decision-completeness and lessons-aware reviewer and the scalability and integration reviewer found nothing that changes what gets built in round 6. The security and adversarial reviewer found one low design item and Codex found four; all five were fixed in the spec after the round, in one or two sentences each, and were not re-reviewed because no seventh round is allowed. They are listed under Left behind with the pull requests that will check them.

Codex returned SERIOUS ISSUES in every round. Its findings narrowed from whole-design gaps in round 1 to edge cases in the merge and retry rules by round 6, but it never returned a clean verdict, and readers should weigh that.

The spec is ready to approve and build, with that disclosure. The approver is the authoring agent, because nothing here amends the constitution or a protected path. Approval is recorded by editing the spec's frontmatter to `approved: true`, with `approved-by` naming who approved it and why. After that, /instar-dev can build proposal 1.

related-work-review-sha256: f3fd5e730f466a373b5fe84c4acda38460636f6738f70d9e7ce351686fc5f5d5
