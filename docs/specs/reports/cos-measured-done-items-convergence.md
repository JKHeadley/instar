# Convergence Report — Chief of Staff measured done items

## ⚠ Cross-model review: DEGRADED — ALL ROUNDS (degraded-all-rounds)

The scripted cross-model pass (`cross-model-review.mjs --family codex-cli`, model gpt-6.2-astra) returned `degraded: timeout` on every attempt. The failures were not real timeouts: each came back in about 5 seconds, including on a three-line test spec, while the same model answered directly through `codex exec` in about 12 seconds. The script path has a defect, which is not fixed here. To get a real outside opinion anyway, two direct `codex exec` reads (gpt-6.2-astra, read-only sandbox, run from the worktree) were made on the round-6 text:

- a full review, verdict SERIOUS ISSUES, 6 design findings, all addressed;
- a verification of those fixes: 4 RESOLVED, 2 NOT RESOLVED plus 2 new defects, all then addressed.

Those direct reads are real GPT-family reviews. They did not go through the script, so the spec-level flag honestly stays `degraded-all-rounds`.

related-work-review-sha256: f9b12e25ccd79bd492750f022c715f31d1ef6871a13b99021f76606789ff4bbd

## ELI10 Overview

The Chief of Staff tracks each project against a "done" list. Today, every item that needs judgement goes to the owner as "looks done and needs your OK", even when the item is technical work that is not finished. Two projects reached the owner this way: one is 0 of 7 clean days, and the other has no verified retest.

This design lets measurable technical items stay with the agents, while every personal decision stays with the owner.

- **The reviewer.** The owner makes one standing choice of a reviewer conversation, and only that conversation may mark an item as technical. The Chief assigns the item with a condition and a date. The project's own agent reports evidence.
- **Personal decisions stay visible.** A project holding a personal decision still shows the owner "needs your decision", and only the owner closes it.
- **Fully measured projects.** A project whose every item is measured done shows "Complete by measurement" on its page. It does not ask the owner and is never closed automatically.
- **The veto.** One tap on the project page returns any item to the owner.

The trade-off is stated openly. The server can prove which conversation granted an item, not that the review was independent. A wrongly granted personal item could therefore leave Needs You. It stays on the project page, is named once in the daily note if it is still unresolved past its date, and is undone with one veto.

## Original vs Converged

- **Who chooses the reviewer.** Originally a config value named the reviewer, which an agent could edit to point at a conversation it controls. The converged design uses one owner tap, stored as a replicated record. Grants are bound to that record, so replacing the reviewer voids the old reviewer's grants.
- **Owner assigning.** Originally the owner could assign an item, which meant typing a condition. The converged design drops that: the owner only grants and vetoes, both by tap.
- **Deadlines.** Originally the deadlines were fixed: 24 h, 7 days, an evidence-digest rule and a two-lapse counter. The converged design has the Chief choose `firstReportBy` and `expectedBy`, with defaults. Each `not-met` report carries its own `nextCheckBy`. Late evidence counts. Overdue items go to the project session as a remeasure message, with bounded retries (round 17) keyed by assignment, generation and deadline. They never reach the owner and are never marked stalled.
- **Closing.** Originally the owner had to confirm every project, item by item. After the Chief's ruling (26621147), a project that is fully measured is "Complete by measurement" with no ask and no automatic close. A project holding a personal judgment still needs the owner's explicit close. That close is one tap covering the measured items, bound to the exact evidence shown and re-checked on the lease holder before anything is written.
- **Verdict.** Verdicts now come from current item states, not history: the earlier "ever in state 1 or 2" wording would have sent both real projects back to the owner. The evidence hash includes an item-state fingerprint, so no verdict is carried forward across a veto, re-grant, reviewer change or rollback.
- **Removed path.** The old unguarded report path on the branch is deleted, and a report without an assignment is refused.
- **Mixed builds.** A record that survives only in stripped form turns its item into the owner's decision.
- **Close writes.** The current close path writes a confirmation before its last re-check. Under this design, a refused close writes nothing.

## Iteration Summary

| Round | Reviewers | Design findings | Left behind | Spec changes |
|---|---|---|---|---|
| 1 | Internal reviewer, all lenses (claude-opus-5-5 subagent); Standards-Conformance Gate: ran (9 flags); codex script: degraded (timeout) | 9 | 5 | Owner-named reviewer, no owner-assign, expected-by, one-tap close, removed old path, posture and decision sections |
| 2 | Standards-Conformance Gate: ran (9 flags); codex script: not run (a missing `timeout` binary made the call fail silently) | 6 | 3 | Chief-chosen deadlines, no lapse counter, bound close, counts not causes |
| 3 | Standards-Conformance Gate: ran (6 flags); codex script: degraded (timeout) | 2 | 4 | Grants bound to the reviewer record, a one-time owner note, per-grant self-review refusal |
| 4 | Jobs and Projects design review (d6124309); internal reviewer (claude-opus-5-5 subagent, 3 design findings); Standards-Conformance Gate: ran (9 flags); codex script: degraded (timeout) | 7 | 5 | Exactly-once visibility on both schemas, filter on and off; signed close re-check on every path; nextCheckBy; reopen key; Face ID wording; Projects page and Finish read states; overdue goes to the project session |
| 5 | Chief rulings e093a837 then 26621147 (supersedes), relayed by Jobs and Projects; Jobs and Projects 9f54d07c review | 4 | 0 | Complete by measurement with no ask or closure; verdict from current states; met has no expiry; accurate residual risk |
| 6 | Direct codex read (gpt-6.2-astra), full review plus verification of the fixes; Standards-Conformance Gate: ran (8 flags) | 8 | 6 | No carry-forward across item changes; superseded never revives; remeasure through agent message; nothing written on a refused close, including appendOwnerNeedsDecision; Momentum never hides a decision card; stripped record means owner's decision; generation in the request key |

The internal reviewers in rounds 1 and 4 ran on claude-opus-5-5 subagents, the same model as the authoring session.

## Proportion

Tier 2. The spec is about 240 lines; a Maturation plan section was added at stamping (no design change). Six rounds were used, which is the Tier 2 cap. The effort is high for the size: much of it came from two Chief rulings during the review and from the scripted cross-model failure. The verification read after round 6 found the last 4 issues, and all 4 are addressed in the text, but no later full round re-read them.

## Left behind

- **Rule 26 (a `met` report is only a symbol).** Accepted. On a project holding a personal judgment, the owner corroborates `met` at close. On a fully measured project, "Complete by measurement" is shown and the project stays open, so nothing is certified or closed on the symbol alone.
- **Rule 28 / independence.** Accepted, and stated in §2.6 as the residual risk. A fix would need session-spawn provenance, which the server does not record today. That is a candidate for a separate change.
- **Rule 39 (outcome baseline).** The daily counts are activity, not causes. A baseline of false asks before and after the change is left for the live proof.
- **Rule 87 (daily-note line).** Kept as a single line, sent once, only for items still unresolved past `expectedBy`. The Chief ruled that the owner gets this visibility.
- **Rule 123 (team sharing).** This agent has one owner. The reviewer sees only done lists the Chief already reads. Multi-owner sharing is out of scope.
- **Rule 57 (one request per deadline).** Re-sends are allowed per tick until delivery is confirmed, so a lost delivery is retried.
- **Precision items** (test numbering, small wording) were fixed in passing.

## Experience fit

- **Source.** The owner's goal, relayed through Chief b7ef1a81 and the Chief rulings: stop false "looks done" asks without hiding any personal decision, and keep owner actions to one standing choice with no per-project taps.
- **Fully measured projects.** The ordinary journey has no owner action. The project shows "Complete by measurement" on its page, and closing it is optional.
- **Mixed projects.** There is one "needs your decision" card, then one confirm with the evidence shown.
- **Repeated asks.** None are added: the reviewer choice is asked once, and the daily-note line appears at most once per item.
- **Contrasting case.** A wrongly granted sole personal item leaves Needs You (see Left behind, Rule 28). The veto and the project page keep it reachable.
- **Evidence limits.** The design rests on two real projects, 61449 and 9210. No live run has happened yet; it is required after merge as the Live-User-Channel Proof.

## Full Findings Catalog

- **Round 1, internal reviewer** (9 design):
  - The old unguarded path is still on the branch.
  - The reviewer config is agent-settable.
  - Multi-machine posture is missing.
  - Measurement has no limit; the digest rule can be gamed.
  - Confirm-done forces per-item checks.
  - Schema 2 visibility is unstated.
  - The app surface has no named owner.
  - Owner-assign needs typed text.
  - Decision sections are missing.

  All addressed.
- **Round 1, gate** (9 flags): Rules 26, 57 ×2, 26, 120, 31, 39 and 62, plus open questions. Addressed: deadlines, the one-tap close, live proof, outcome counts, sections. Rule 26 accepted.
- **Rounds 2–3, gate:**
  - Addressed: the 24 h floor became Chief-chosen; the stuck counter was dropped; the reviewer record is bound to grants; the owner note is once only; self-review is refused per grant; the close is bound to signed reports.
  - Accepted: Rules 26, 39 and 123.
- **Round 4, internal reviewer:**
  - The Projects page and Finish ignored item states: addressed.
  - There was no stall list: overdue now goes to the project session.
  - §1 described code that does not exist: corrected.
- **Round 4, Jobs and Projects** (d6124309):
  - Exactly-once visibility with the filter on and off.
  - Signed-set re-check on the lease holder.
  - nextCheckBy and the expectedBy fallback.
  - Owner grant and separation re-check.

  All addressed.
- **Round 5:**
  - Chief 26621147 (complete by measurement, no auto-close): addressed. The automatic closure from e093a837 was superseded and never specified.
  - Jobs and Projects 9f54d07c (current states, not history; met lapse undefined; residual risk wording): addressed.
- **Round 6, codex:**
  - Carry-forward.
  - Revival.
  - check-requested not reaching the session.
  - Confirm written before the re-check, and appendOwnerNeedsDecision.
  - Momentum hiding answer cards.
  - Stripped payloads.

  Verification: 4 resolved, then Momentum, stripped records, duplicate delivery and the reopen key were addressed.
- **Round 6, gate** (8 flags): Rules 26, 28, 1 (revival), 57, 8, 87, 39 and 123. Rule 1 was addressed by permanent supersession. Rule 8 is addressed by the Chief summary plus the one-time owner note. The rest are in Left behind.

## Post-convergence addition (Chief 8575a5d5)

After the stamp, the Chief required installed proof of reviewer independence. That proof is not available under the same-OS-user session model, so §2.1 now states that reviewer grants ship disabled (403 `reviewer-grants-disabled`) and that the `measurement-reviewer` record cannot be written. This narrows the design: only one route is turned off. No behaviour is added, so no further review round was run, and Jobs and Projects was informed.

## Post-convergence redesign (Chief 5f5c8f99, dcacc18f)

The Chief withdrew the reviewer appointment and declined isolation. The design now works like this:
- The Chief designates each item, with documented technical evidence and a distinct reviewer's recorded agreement.
- A personal or ambiguous item never moves, whatever the project's count (reading b, confirmed in dcacc18f).
- An item leaves Needs You only after the Chief's notice for that exact item, with a working one-tap restore, is confirmed delivered in the owner's conversation.
- A restore wins over delayed receipts and retries in any arrival order.
- The project row stays, and nothing closes automatically.

The grant and reviewer records are removed, and a `move-notice` record is added. Tests 1, 2, 3, 6, 7, 14 and 18 are rewritten for these rules, including the mixed-project, failed-delivery, stale-approval and concurrent-removal cases. The remaining loss paths are listed in §2.6. Jobs and Projects reviews this revision before the build is handed off.

## Rounds 7–10 on the revised text (Jobs and Projects 569f33e8)

Jobs and Projects accepted design 7422ee00 for build and required two explicit checks: (A) the named review is a real, matching agreement; (B) `delivered: true` comes from the exact receipt to the owner's conversation, with a working restore. Both are now written into §2.3 and covered by tests 22 and 23.

- **Standards-Conformance Gate:** four runs on the revised text, all checked. Rounds 7a and 7b raised 9 and 10 flags. Rounds 10a and 10b raised 7 and 9: Rules 93, 26, 55, 57, 52, 72 and 123, plus Near-Silent Notifications. The same standing items were accepted in earlier rounds (Left behind). Rule 26 (Verify the State) is now answered directly: the fold re-checks the review record and the receipt behind every move.
- **Direct codex reads (gpt-6.2-astra), scripted path still degraded:**
  - Round 7: 5 design findings. A quoted agreement inside a dissent could pass. One review could be spent twice concurrently. A designation in flight across a restore could commit later. The fold trusted forced records. A failed retry could break the delivered restore link. All five were fixed: an exact structured review, a lock plus earliest-spend, `restoreKey`, a verifier that re-reads the sources, and a stable restore token.
  - Round 8: all 5 RESOLVED. 2 new findings. A forced designation could cite a genuine review; this is covered by the place-bound routes and a structural builder test, and the store-level limit is stated. The duplicate-versus-newest order is now fixed to fail toward visible. The review also moved from agent messages, whose sender is caller-written (`MessageRouter.markUnverifiedSender`), to a place-bound `measure-review` record.
  - Round 9: all RESOLVED. 2 new findings: the retry identity now compares the full payload, and check B now requires the `why`.
  - Round 10: both RESOLVED. 1 new finding: a retry that omits its dates is now resolved against the original time. It failed safe (the item stayed visible) and was fixed in one line.
- **Converged at round 10.** The remaining limits are the ones the Chief accepted (same OS user; the store does not sign records), stated in §2.6 and §2.3.

## Rounds 11–12: protection by default (Chief ac12a2ef, Jobs and Projects 7902a0a2)

The Chief ruled that every unmarked or ambiguous item is protected by default. §2.1 now carries the `item-classification` record, a table of what the server enforces and what depends on review, the supported route, and the plan for the four existing personal items. Those are recorded as `personal` through a non-author review after merge, with no owner tap. Test 1 now uses the real unmarked shapes.

- **Standards-Conformance Gate:** round 11 checked, 11 flags. They are the standing items (Rules 57, 93, 26, 55, 52, 87, 72, 123), plus Rules 61, 8 and 4. Rule 4 (Structure Decides Alone Only on an Exact Match) is answered by the table: the server decides alone only on exact records (classification values, owner mark, checkRef, binding). Whether a technical classification is right is left to review.
- **Codex round 11:** 3 design findings, all fixed.
  1. A classification could attach to text the reviewer never saw. Technical classifications and agreeing reviews now carry the checkRef the reviewer read, else 409 `item-changed`.
  2. A rebind could clear a block. Blocks now follow the checkRef across bindings, and technical classifications count only on their own binding.
  3. A non-holder could accept a block that the holder had not yet seen. Classification is now holder-only under the designation lock.
- **Round 12:** the fixes are tested (53 unit tests passing). These are exact one-mechanism fixes that the round-11 reader named, so no further read was run. The same-OS-user and store-signing limits remain as the Chief accepted them.

## Round 13: test 1 on the real two-item shape (Jobs and Projects 0a471634)

Test 1 changed to the shape the four projects actually have: a passing automatic check plus an unmarked owner-confirms judgment. This is the path where the passing check produces a confirm. It now compares a control world with a classified-and-challenged world on the verdicts, the note and Confirm action, the `GET /chief-of-staff` rows, the Needs You rows (schema 1) and the wait-card input (schema 2). Route-handler tests were added. The design is unchanged, so no review round was needed (test-only change).

## Round 14: receipt identity (Jobs and Projects 948af216)

Check B now binds the receipt to the exact message id and to the agent's own outbound direction, in both the receipt record and the match. The Telegram source reads the root topic's outbound log row for that id. Tests cover an inbound copy, and another outbound message with identical text and link under another id; neither satisfies the pending notice. This is a single-mechanism fix of a precisely named gap, so no further review round was run.

## Round 15: durable receipt (Jobs and Projects df0e1379)

The server read the receipt from the newest 200 topic messages, so after 200 newer messages a moved item came back and its notice counted as pending again. The fix:
- the read is an exact message-id lookup over the whole log, bounded below by the notice time;
- a matched receipt is remembered for the process;
- a designation whose notice was once confirmed is never re-sent;
- when the receipt is unreadable the item shows again, and it moves back once the receipt reads.

Delivered (accepted by Telegram) stays distinct from read by the owner. This is a single-mechanism fix of a precisely named gap, so no further review round was run.

## Round 16: receipt lifecycle (Jobs and Projects 260cde39)

The restart lookup now anchors on the earlier of the designation's time and the original send record, never the confirmation record's own time. The per-process match is keyed by the exact restore action, so a link or secret change forces a fresh read. That read fails against the old delivered text: the item shows again, without a re-send. Both cases are tested.

## Round 17: text matched to the built behaviour

Building the server side fixed details the text had left open, and changed one rule (the remeasure cap, below). The spec now states: what the restore link does on open and on a current or older link; that a restore may be recorded on any machine and says when it was not rechecked yet; that no public address means no item moves; how a Finish or Confirm-done tap carries the picture it showed; that the owner-needs completion refuses while an item is moved; that a remeasure request waits for the project's own running session, and that it is sent at most five times for one deadline. The last one is a rule change, not a clarification: the earlier text promised at-least-once delivery and let a failing send repeat every tick. It is now a bounded retry with no guarantee of delivery. Jobs and Projects agreed the cap (42b25b63) and asked for three corrections, all made: the delivery wording, finding a held message again after a restart, and re-reading the lease and attempts around each wait, with a 15-minute wait after a takeover. Jobs and Projects then reviewed the lease checks and handoff tests and agreed (a7ddc88d), accepting that extra attempts are possible when replication is delayed beyond 15 minutes. The server restore and end-to-end tests are separate and had no result when this round closed.

## Convergence verdict

Converged at the round-6 cap. The last round's design findings, including the verification read, are all worked into the spec, and the remaining items are recorded above with reasons. None is a remaining safety, security or data-loss defect: the residual-risk item is stated and bounded by the veto, the project page and the fact that no project closes on its own. The cross-model posture is `degraded-all-rounds` for the scripted path, with two direct codex reads recorded. The spec is ready for approval by the agent, citing the Jobs and Projects design review and the Chief rulings.
