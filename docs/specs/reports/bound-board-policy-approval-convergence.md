# Convergence report: bound board-policy approval, version one

related-work-review-sha256: 00c52178dec40cff02b0ce6388b25493523d9020f54a4d4e6b25a97dd5e22da6

## In plain words

Justin said "agent cards start" on 22 November. This change lets him confirm that with one card and one Face ID tap. The tap starts exactly the 448 waiting cards he is shown, then new agent-only cards. Anything sent outside still asks him, and the 28 paused cards stay paused. Before this work, a tap would have been used up and changed nothing. It could also have started cards he was never shown.

## Iteration summary

- **Rounds 1 to 6 (broad design, 2 Dec).** Six internal reviewers per round, the codex cross-model pass, and the constitution check every round. The design grew to about 30 hours of build with general multi-machine hardening. The Chief of Staff refused that scope (444f75ea), and the narrow version was accepted (a13d7da6). The broad design is kept as `bound-board-policy-approval-followups.md`, and its pieces A to G are tracked as CMT-2658.
- **Identity's row marking** (c6f07308, 9ff8a7b2). All twelve rows required. Evidence asked for on rows 6 and 7. One further independent round authorised on the narrow spec, as an exception to the six-round cap.
- **Round 7 (narrow spec, 2 Dec 23:10-23:27 PST).** Security and adversarial, integration and deployment, and lessons-aware with decision-completeness, plus the codex cross-model pass (gpt-6.2-astra, verdict SERIOUS ISSUES, four design findings and one precision finding).
  - Standards-Conformance Gate: ran (11 flags).
  - All 21 findings were fixed or answered in revision 2. The table is in the spec, "Review round".
- **Identity's read of revision 2** (a3470f39). Accepted the causal fold in place of a dispatch quorum, strict-value encoding for older readers, and PIN narrowing with notice. Required three amendments: an exact cohort check at apply, consumption exclusivity, and truthful wording under partition. Revision 3 made them, and added the accepted-delivery floor.
- **Identity's approval of revision 3** (5b38f24c, digest a460e23c4cc3742a…). Approved for implementation, with no extra convergence round. After that approval, only structural sections required by the tagging gate were added: the maturation plan, and the "*(none)*" form of Open questions. The design is unchanged.

## Material findings and dispositions

- **Older machine stream stall** (security F1). Fixed: the record keeps the strict value, and the approval lives in the `bound` field.
- **Fixed-id cards gaining the post-approval marker** (security F2). Fixed: the marker is set by the server, only on random-id creates, and `pausedIds` never qualify.
- **"Nothing started" said and then contradicted** (security F3; Identity amendment 3). Fixed: a void record, confirmed counts only, and a late correction.
- **The old plain `outward-only` path would go live when wired** (integration 1). Fixed: the plain kind can only narrow, and open requests of that kind are closed.
- **Silent subset after consumption** (Identity amendment 1). Fixed: the exact signed cohort is checked before consumption and again before release, and a stale board refreshes the card.
- **Consumption exclusivity** (Identity amendment 2). Answered: the Face ID proof is a single-use in-memory challenge on the issuing holder, and two taps during a split lease fail closed in the fold. Tests are specified.
- **Constitution flags.** Each has a disposition in the spec's table. The 12-hour ceiling, the 15-minute recovery deadline and the 60-word card limit are kept, with their stated bases.

## Experience fit

- **Source.** Justin, 153084: "User approval flows should almost always be just a few steps for the user and should be EXTREMELY CLEAR", with a short recommendation, a clear account of what Approve does, and a chance to say why on Decline.
- **The journey.** One card of 51 words plus three buttons, with a recommendation, a plain statement of what Approve starts, and Decline with a reason. Then one Face ID tap: two steps from Telegram, which opens the app's Face ID, or one step in the app.
- **Contrasting cases.**
  - A stale board refreshes the card instead of using the tap, at most three times per window.
  - Revision 1 had a "Turn off" button. It was removed, because it added an owner step that no agent-side need required.
- **Limits of the evidence.** The phone's approvals are not yet switched on for the Studio: approval delivery reads `setup`. So the card cannot be sent until that one-time step happens. The spec forbids sending before then, and the Chief of Staff has been told.
- **Disposition.** The ordinary journey meets the stated outcome.

## Cross-model review

codex-cli (gpt-6.2-astra), round 7: SERIOUS ISSUES. All four design findings were fixed or superseded by Identity's amendments. The precision finding (keyword recall in related work) was answered in the spec's table.

Stamp note (2026-12-03 06:38 PST): the related-work review digest moved from 032cfe0ce211a90e8572fb3874a427251a613816550237b90b660691e64d7b60 to 00c52178dec40cff02b0ce6388b25493523d9020f54a4d4e6b25a97dd5e22da6 only because five tracking comments naming CMT-2658, and that commitment's generated excerpt as one quoted line, were added beside the existing follow-up mentions, as the commit gate's deferral rules require. With those additions removed, the body hashes to the reviewed digest exactly; no reviewed text changed.
