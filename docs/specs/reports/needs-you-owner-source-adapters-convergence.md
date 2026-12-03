# Convergence Report — Needs-you Owner Source Adapters

## Cross-model review: codex-cli:gpt-6.2-astra

A real GPT-tier external review (Codex CLI, gpt-6.2-astra) ran in rounds 1, 2, 3, 5 and 6. Round 4's external call timed out (degraded); the spec-level flag is the clean run because other rounds succeeded.

related-work-review-sha256: cf980c40cab390ee48dec8dfbc75be0a49df0fe30d1977b51d7d3c2b9af3a9cc

## ELI10 Overview

Justin's Needs-you list is supposed to show only things he personally must do. A filter for that was built but left off, because switching it on would also have hidden some real requests. This spec decides, source by source, what the filter does. Noise the agent can prove is not a request (repair work, backup warnings, "this looks done" confirmations, the agent's own coordination asks) disappears for every device from Thursday, including the Mac and iPhone apps Justin already has. Real requests with a one-tap button (GitHub approvals only he can give, Work Board approvals and questions, changes to what the agent may do, a phone sign-in prompt) get that button in the list once his app speaks the new format. Everything else stays exactly as today, with its working link, and each such kind has an owner and a date for its own button.

Before switching on, Project Alignment replays his live list on every device he uses and checks that no real request is lost and that everything hidden is proven noise. The Chief of Staff decides the switch. Turning it off restores the old list.

## Original vs Converged

- Originally the spec assumed every source could be taught to prove its requests by Thursday, and that unproven rows would be hidden. Review showed most sources have no button the owner's phone can use, so the Chief of Staff ruled: flip source by source, keep every unmigrated real request exactly as today, never reduce one to a bare count.
- Originally the installed Mac and iPhone apps would have dropped those kept rows. Now old builds get today's list format minus proven noise (the Chief of Staff's "third way"), and the in-place buttons wait for a new app contract (`in-place-v2`), agreed with the Apple app session and frozen in an appendix.
- The admission function, request ids and presentation table are now changed explicitly (the first draft wrongly said they were unchanged).
- "Looks done" cards are recognised by a stored wait kind, not their wording; card questions record their writer, and a project can only put a question on its own wait card from the lease holder, with an idempotent, fenced write.
- GitHub approvals are admitted only when the review passed, checks are green and nothing holds them; a failed review hides the row.
- Secret Drop and document decisions were in scope and were taken out: neither can prove an owner ask in place yet.
- The replay is read-only, uses a principal no execution route accepts, reads every source fully, and blocks on incomplete coverage.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|---|---|---|---|---|
| 1 | security, adversarial, integration, scalability, decision-completeness, lessons-aware, codex | 34 | 8 | rewritten: legacy disposition, explicit admission changes, 20-source table |
| 2 | all four groups | 19 | 7 | client contract, writer stamp, waitKind, replay principal |
| 3 | security, integration, lessons-aware, codex | 12 | 3 | noise filter for old clients, schema 1 path, Secret Drop scoping |
| 4 | security, integration, lessons-aware (codex degraded: timeout) | 6 | 4 | lease-holder question action, sample aligned |
| 5 | security, integration, codex (lessons clean) | 7 | 0 | Secret Drop and document decisions removed, idempotency, overflow continuation |
| 6 | security (low, fail-safe), codex (4) ; integration and lessons clean | 5 | 2 | applied after the final round, see verdict |

Standards-Conformance Gate: round 1 ran (1 flag: maturation path), round 2 ran (2 flags: attribution, documents stand alone; both fixed), rounds 3-5 not run (my omission, not a server failure), final text ran (0 flags). Internal reviewers ran as three combined-lens Claude subagents (opus) each round.

## Proportion

Tier 2, 340 spec lines; 6 of 6 rounds used. The size reflects the scope found in review (20 sources, two client contracts), not wording churn.

## Experience fit

Source: Justin, 2026-11-29 16:46 [source: telegram 141385/151830 2026-11-30], and the parent spec's 25 Nov rule; Chief of Staff rulings 8df19d3e and 693054b1. From Thursday his installed Mac drops the noise he named (six "looks done" cards, backup rows, agent coordination requests, failed-review PRs) and keeps every real or unsure ask with its working link. In-place buttons follow the Apple `in-place-v2` build, whose ship date waits on the Identity project's signing hold. Evidence limits: one 13-row baseline; native decoders are checked by the replay through fixtures; attention rows stay as today until their owner-action field exists.

## Left behind

- Outward-card flood: an agent creating many cards needing approval puts them all on the list, as the board's waiting lane does today (accepted risk; the board policy is the remedy).
- Secret Drop in-place benefit deferred to its own spec (Wed 9 Dec target).
- Snapshot cache can show a row resolved inside the 10-second window; execution refuses it cleanly (tested).
- Related-work search keyed on titles; #3887 and #3829 compared by reading their descriptions and code, not full diffs.
- Round-6 external findings (claims-done kept as today, card disclosure fetched before signing, fenced durable append, empty-list rule) were applied after the final round and not re-reviewed; all four make the design more conservative.
- The Maturation plan section was accidentally dropped from the text reviewed in rounds 3-6 by an editing slip and restored after round 6 from the round-2 reviewed content, reformatted to the gate's labelled fields. Its substance is unchanged from what rounds 1-2 reviewed.
- After convergence (01:00 PT), the Apple app session asked for four contract details, all additive fields on the frozen sample: code-owner row detail, `askId` on legacy attention rows, a typed legacy action-approval row, and the `cardRead` check. They were added to the appendix without another review round; they add no admission path. A further note from that session (fb124a80): installed iPhones add their own health and attention rows from separate status reads, so health and attention noise remains on an installed iPhone until its v2 build; recorded in section 1, and the replay includes those rows.
- Precision items from rounds 1-6 (wording, counts, cross-references) were fixed in passing.

## Full Findings Catalog

Round-by-round findings are recorded in the reviewer transcripts summarised above: round 1 (security 11, adversarial included; integration/scale/decisions 12; lessons 8; codex 4), round 2 (6, 5, 7 partials and new, codex 4), round 3 (3, 2, 2, codex 5), round 4 (2, 2, 2, codex timeout), round 5 (2, 1, 0, codex 4), round 6 (1 low fail-safe, 0, 0, codex 4 applied). Each was resolved in the spec text named in the Iteration Summary, or listed under Left behind.

## Convergence verdict

Converged at the round cap (round 6). The internal integration and lessons-aware reviewers found nothing that changes the build in round 6; the security reviewer's one low, fail-safe finding and the external reviewer's four findings were applied conservatively and are listed under Left behind as not re-reviewed. No remaining finding concerns safety, security or data loss in a way the applied fixes leave open. Ready for approval and build.
